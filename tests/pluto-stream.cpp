// SPDX-License-Identifier: GPL-3.0-only
// Exercise the real queue and stdout writer without opening an SDR.
#include <SoapySDR/Device.hpp>
#include <SoapySDR/Errors.hpp>
#include <cstdio>
#include <vector>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
#include "../pluto-rx.h"

static std::atomic<bool> full{false};
static bool slowWriter(const float*,size_t){
    while(!full.load())std::this_thread::yield();
    return true;
}

class Sequence : public SoapySDR::Device {
    int block=0;
    int sequence=0;
public:
    int blocks=4;
    int readStream(SoapySDR::Stream*,void*const* ptr,size_t n,int&,long long&,long) override {
        if(++block>blocks)return SOAPY_SDR_TIMEOUT;
        if(block==3)n-=7;
        auto *out=static_cast<float*>(ptr[0]);
        for(size_t i=0;i<n;++i){
            out[2*i]=float(sequence);
            out[2*i+1]=-float(sequence++);
        }
        return int(n);
    }
};

int main(int argc,char**){
#ifdef _WIN32
    _setmode(_fileno(stdout),_O_BINARY);
#endif
    PlutoStatus status("");
    Sequence device;
    if(argc>1){
        device.blocks=6;
        std::thread release([]{
            std::this_thread::sleep_for(std::chrono::milliseconds(250));
            full=true;
        });
        int result=bufferedRx(device,nullptr,65536,status,-1,slowWriter);
        release.join();
        return result==SOAPY_SDR_OVERFLOW?0:1;
    }
    return bufferedRx(device,nullptr,131072,status,-1)==SOAPY_SDR_TIMEOUT?0:1;
}
