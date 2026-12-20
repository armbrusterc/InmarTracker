// SPDX-License-Identifier: GPL-3.0-only
#pragma once
#include <array>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <mutex>
#include <thread>
#ifdef INMAR_IIO_STATUS
#include <iio.h>
#endif

// Read only. A pre-existing sticky bit cannot be attributed to this session.
class PlutoStatus {
#ifdef INMAR_IIO_STATUS
    iio_context *ctx=nullptr;
    iio_device *rx=nullptr;
public:
    explicit PlutoStatus(const std::string &uri) {
        if(uri.rfind("ip:",0)!=0)return;
        ctx=iio_create_context_from_uri(uri.c_str());
        if(ctx){
            iio_context_set_timeout(ctx,500);
            rx=iio_context_find_device(ctx,"cf-ad9361-lpc");
        }
    }
    ~PlutoStatus(){if(ctx)iio_context_destroy(ctx);}
    int read(){
        uint32_t bits=0;
        return rx && !iio_device_reg_read(rx,0x80000088,&bits) ? int((bits&4)!=0) : -1;
    }
#else
public:
    explicit PlutoStatus(const std::string &){}
    int read(){return -1;}
#endif
};

// One producer, one writer. Slots stay occupied until stdout has consumed them.
inline bool writeIQ(const float *data,size_t count){
    return fwrite(data,sizeof(float)*2,count,stdout)==count&&!fflush(stdout);
}

inline int bufferedRx(SoapySDR::Device &dev,SoapySDR::Stream *stream,size_t frames,PlutoStatus &monitor,
                      int baseline,bool (*writeBlock)(const float*,size_t)=writeIQ){
    using Clock=std::chrono::steady_clock;
    struct Slot{std::vector<float> iq;size_t count=0;};
    // Four outstanding writes plus one slot dedicated to the next refill.
    std::array<Slot,5> ring;
    for(auto &slot:ring)slot.iq.resize(frames*2);
    std::mutex mutex;
    std::condition_variable ready;
    size_t head=0,used=0;
    bool done=false,broken=false;
    std::atomic<int> overflow{baseline==1?2:baseline};
    auto lastCheck=Clock::now();
    std::thread writer([&]{
        std::unique_lock lock(mutex);
        while(true){
            ready.wait(lock,[&]{return done||used;});
            if(!used)return;
            auto &slot=ring[head];
            lock.unlock();
            for(size_t pos=0;pos<slot.count;){
                size_t n=std::min<size_t>(65536,slot.count-pos);
                if(!writeBlock(slot.iq.data()+2*pos,n)){
                    lock.lock();broken=true;return;
                }
                pos+=n;
            }
            // Keep status queries off the acquisition thread.
            if(overflow==0&&Clock::now()-lastCheck>=std::chrono::seconds(5)){
                overflow=monitor.read();
                lastCheck=Clock::now();
            }
            lock.lock();
            head=(head+1)%ring.size();
            --used;
        }
    });
    auto finish=[&]{
        {std::lock_guard lock(mutex);done=true;}
        ready.notify_one();
        writer.join();
    };
    int result=0;
    try{
        bool settling=true;
        while(true){
            std::unique_lock lock(mutex);
            if(broken){result=SOAPY_SDR_STREAM_ERROR;break;}
            auto &slot=ring[(head+used)%ring.size()];
            lock.unlock();
            void *ptr=slot.iq.data();
            int flags=0;
            long long ns=0;
            auto start=Clock::now();
            result=dev.readStream(stream,&ptr,frames,flags,ns,3000000);
            auto end=Clock::now();
            if(result<=0){if(!result)result=SOAPY_SDR_TIMEOUT;break;}
            if(settling){settling=false;continue;}
            slot.count=result;
            lock.lock();
            if(used==ring.size()-1){
                fprintf(stderr,"IQ_DROP %d\n",result);
                result=SOAPY_SDR_OVERFLOW;
                break; // Drain previous frames, then reconnect with fresh DSP state.
            }
            auto depth=++used;
            lock.unlock();
            ready.notify_one();
            fprintf(stderr,"IQ %d %.3f %.3f %d %zu\n",result,
                std::chrono::duration<double,std::milli>(end.time_since_epoch()).count(),
                std::chrono::duration<double,std::milli>(end-start).count(),overflow.load(),depth);
        }
    }catch(...){finish();throw;}
    finish();
    return result;
}
