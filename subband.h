#pragma once
#include "samples.h"
#include "ddc.h"
#include <array>
#include <numbers>

// Keep JAERO's clock fixed. Integer decimation first limits the source to
// a 300 kHz subband. A fractional delay FIR corrects the residual rate.
class Subband {
    static constexpr int phases=512, taps=24;
    Ddc front;
    std::vector<double> buffer;
    std::array<std::array<double,taps>,phases> coefficients{};
    double step,position=taps/2-1;
public:
    Subband(int offset):front(sampleRate,offset,480000,300000),step(front.outputRate()/480000){
        if(step==1)return;
        for(int p=0;p<phases;p++){
            double total=0;
            for(int i=0;i<taps;i++){
                double x=(i-(taps/2-1)-double(p)/phases)*std::numbers::pi;
                double c=(x==0?1:std::sin(x)/x)*(.5+.5*std::cos(x/(taps/2)));
                coefficients[p][i]=c;
                total+=c;
            }
            for(auto &v:coefficients[p])v/=total;
        }
    }
    void process(const float* data,int n,std::vector<double>& out){
        out.clear();
        if(step==1){front.process(data,n,out);return;}
        front.process(data,n,buffer);
        while(int(position)+taps/2<int(buffer.size()/2)){
            const int base=int(position)-taps/2+1;
            const auto &weights=coefficients[int((position-int(position))*phases)];
            double re=0,im=0;
            for(int j=0;j<taps;j++){
                re+=weights[j]*buffer[2*(base+j)];
                im+=weights[j]*buffer[2*(base+j)+1];
            }
            out.push_back(re);out.push_back(im);
            position+=step;
        }
        int consumed=int(position)-taps/2+1;
        buffer.erase(buffer.begin(),buffer.begin()+2*consumed);
        position-=consumed;
    }
};
