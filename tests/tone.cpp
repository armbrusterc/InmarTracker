// Local test factory. No USB access. A tone at +Fs/16 exercises the native
// reader, CF32 pipe, FFT normalization and bin mapping as one chain.
#include <SoapySDR/Registry.hpp>
#include <SoapySDR/Device.hpp>
#include <SoapySDR/Version.hpp>
#include <cmath>
#include <stdexcept>
using namespace SoapySDR;
class Tone:public Device {
    double rate=0;
    size_t phase=0;
public:
    void setSampleRate(int,size_t,double r) override {rate=r;}
    double getSampleRate(int,size_t) const override {return rate;}
    void setFrequency(int,size_t,double,const Kwargs&) override {}
    void setBandwidth(int,size_t,double) override {}
    void setGain(int,size_t,double) override {}
    Stream *setupStream(int dir,const std::string& fmt,const std::vector<size_t>&,const Kwargs&) override {
        if(dir!=SOAPY_SDR_RX||fmt!="CF32")throw std::runtime_error("Unexpected format");
        return reinterpret_cast<Stream*>(this);
    }
    int activateStream(Stream*,int,long long,size_t) override {return 0;}
    int deactivateStream(Stream*,int,long long) override {return 0;}
    size_t getStreamMTU(Stream*) const override {return 8192;}
    void closeStream(Stream*) override {}
    int readStream(Stream*,void*const* ptr,size_t n,int&,long long&,long) override {
        float* out=static_cast<float*>(ptr[0]);
        for(size_t i=0;i<n;i++){
            double p=2*3.141592653589793*(phase++%16)/16;
            out[2*i]=std::cos(p)*.5;
            out[2*i+1]=std::sin(p)*.5;
        }
        return int(n);
    }
};
static Registry tone("inmartest",[](const Kwargs&){return KwargsList{Kwargs{}};},
    [](const Kwargs&)->Device*{return new Tone;},SOAPY_SDR_ABI_VERSION);
