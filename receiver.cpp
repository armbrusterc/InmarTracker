#include <SoapySDR/Device.hpp>
#include <SoapySDR/Formats.hpp>
#include <SoapySDR/Registry.hpp>
#include <SoapySDR/Modules.hpp>
#include <SoapySDR/Errors.hpp>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>
#ifdef _WIN32
#include <io.h>
#include <fcntl.h>
#endif
#include "pluto-rx.h"
using namespace SoapySDR;
constexpr int RX=SOAPY_SDR_RX;
int main(int argc,char** argv) try {
#ifdef _WIN32
    _setmode(_fileno(stdout),_O_BINARY);
#endif
    if(argc==2&&std::string(argv[1])=="--drivers"){
        loadModules();
        for(auto &[name,_]:Registry::listMakeFunctions())puts(name.c_str());
        return 0;
    }
    if(argc!=6&&argc!=7)return 2;
    const size_t frames=argc==7?std::stoul(argv[6]):0;
    if(frames&&(frames<65536||frames>2097152||(frames&(frames-1))||
        std::string(argv[1]).find("driver=plutosdr")!=0))return 2;
    const double rate=std::stod(argv[2]),hz=std::stod(argv[3]),bw=std::stod(argv[4]);
    auto release=[](Device* d){Device::unmake(d);};
    std::unique_ptr<Device,decltype(release)> dev(Device::make(std::string(argv[1])),release);
    if(!dev)throw std::runtime_error("Receiver unavailable");
    dev->setSampleRate(RX,0,rate);
    if(bw>0)dev->setBandwidth(RX,0,bw);
    dev->setFrequency(RX,0,hz);
    if(std::string(argv[5])=="auto"){
        if(!dev->hasGainMode(RX,0))throw std::runtime_error("Select manual gain on this receiver");
        dev->setGainMode(RX,0,true);
    }else{
        if(dev->hasGainMode(RX,0))dev->setGainMode(RX,0,false);
        dev->setGain(RX,0,std::stod(argv[5]));
    }
    const double actual=dev->getSampleRate(RX,0);
    if(!std::isfinite(actual)||std::abs(actual-rate)>(frames?1.:.5))
        throw std::runtime_error("Device returned "+std::to_string(actual)+" samples/s; select a supported rate");
    PlutoStatus monitor(frames?KwargsFromString(argv[1])["uri"]:"");
    const int baseline=monitor.read();
    Kwargs options;
    if(frames)options["bufflen"]=std::to_string(frames);
    auto stream=dev->setupStream(RX,SOAPY_SDR_CF32,{0},options);
    if(frames&&stream&&dev->getStreamMTU(stream)!=frames){
        dev->closeStream(stream);
        throw std::runtime_error("Pluto driver did not honor bufflen. Update SoapyPlutoSDR.");
    }
    if(!stream)throw std::runtime_error("Cannot create CF32 receive stream");
    const size_t n=std::clamp<size_t>(dev->getStreamMTU(stream),4096,65536);
    std::vector<float> samples(frames?0:n*2);
    void* ptr=samples.data();
    int result=dev->activateStream(stream);
    if(result<0)throw std::runtime_error(SoapySDR::errToStr(result));
    int timeouts=0;
    if(frames){
        result=bufferedRx(*dev,stream,frames,monitor,baseline);
    }else while(true){
        int flags=0;
        long long ns=0;
        result=dev->readStream(stream,&ptr,n,flags,ns,500000);
        if(result==SOAPY_SDR_TIMEOUT||result==0){
            if(++timeouts<8)continue;
            result=SOAPY_SDR_TIMEOUT;
        }
        if(result<0)break;
        timeouts=0;
        if(fwrite(samples.data(),sizeof(float)*2,result,stdout)!=size_t(result)||fflush(stdout))break;
    }
    dev->deactivateStream(stream);
    dev->closeStream(stream);
    if(result<0){
        fprintf(stderr,"RX stream: %s\n",SoapySDR::errToStr(result));
        return 3;
    }
    return 0;
}catch(const std::exception& e){
    fprintf(stderr,"%s\n",e.what());
    return 1;
}
