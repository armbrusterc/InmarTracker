// SPDX-License-Identifier: GPL-3.0-only
// Inmarsat-C NCS TDM. Wire format references and test provenance in docs/Signal-Reference.md.
#include "samples.h"
#include <array>
#include <bit>
#include <cmath>
#include <complex>
#include <cstdint>
#include <numbers>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
using IQ=std::complex<double>;
using Frame=std::array<unsigned char,640>;
constexpr double tau=2*std::numbers::pi;
constexpr int rate=9600, symbols=64*162;
constexpr uint64_t syncWord=0x07eacdda4e2f28c2ULL;

// Detect the doubled carrier of a BPSK channel, interpolating the FFT peak.
double carrier(const std::vector<IQ>& iq){
    constexpr int n=8192;
    std::vector<IQ> bins(n);
    for(int i=0,j=0;i<n;i++){
        auto z=iq[i+(iq.size()-n)/2];
        bins[j]=z*z*(1-std::cos(tau*i/n));
        int b=n/2;
        while(j&b){j^=b;b/=2;}
        j|=b;
    }
    for(int h=1;h<n;h*=2){
        IQ step=std::polar(1.,-tau/(2*h));
        for(int i=0;i<n;i+=2*h){
            IQ w=1;
            for(int j=i;j<i+h;j++,w*=step){
                IQ v=w*bins[j+h];
                bins[j+h]=bins[j]-v;
                bins[j]+=v;
            }
        }
    }
    auto mag=[&](int k){return std::abs(bins[(k+n)%n]);};
    int k=0;
    for(int i=-3400;i<=3400;i++)if(mag(i)>mag(k))k=i;
    return (k+(mag(k+1)-mag(k-1))/(mag(k-1)+2*mag(k)+mag(k+1)+1e-30))*rate/(2*n);
}

// Undo row permutation and interleaving directly into soft-decision K=7 Viterbi.
Frame decode(const double* s,int sign){
    std::vector<unsigned char> history(5120*64);
    std::array<double,64> cost{},next{};
    auto symbol=[&](int i){return sign*s[162*((i*23)%64)+2+i/64];};
    for(int t=0;t<5120;t++){
        const double a=symbol(t*2),b=symbol(t*2+1);
        for(unsigned state=0;state<64;state++){
            double metric=(std::popcount(state&109u)%2?a:-a)+(std::popcount(state&79u)%2?b:-b);
            double low=cost[state/2]+metric,high=cost[state/2+32]-metric;
            next[state]=std::max(low,high);
            history[t*64+state]=state/2+(high>low?32:0);
        }
        cost=next;
    }
    int state=std::max_element(cost.begin(),cost.end())-cost.begin();
    Frame data{};
    for(int t=5119;t>=0;t--){
        data[t/8]|=(state&1)<<(t%8);
        state=history[t*64+state];
    }
    unsigned mask=128;
    for(int i=0;i<640;i+=4){
        if(mask&1)for(int j=0;j<4;j++)data[i+j]^=255;
        mask=(mask>>1)|((std::popcount(mask&29u)%2)<<7);
    }
    return data;
}

// Overlap windows so no frame can straddle a search boundary.
class Channel {
    std::vector<IQ> samples;
    long long base=0,last=-100000;
    void search(){
        double hz=carrier(samples);
        std::vector<IQ> integrated(samples.size()+1);
        IQ phase=1,step=std::polar(1.,-tau*hz/rate);
        for(size_t i=0;i<samples.size();i++,phase*=step)
            integrated[i+1]=integrated[i]+samples[i]*phase;
        // Recover timing from the symbol-rate cyclic component of matched-filter energy.
        std::vector<IQ> z;
        IQ timing=0;
        double offset=0;
        for(int i=8;i+1<int(integrated.size());i++){
            timing+=std::norm(integrated[i]-integrated[i-8])*std::polar(1.,tau*(i%8)/8);
            if(i>=8+2048)timing-=std::norm(integrated[i-2048]-integrated[i-2056])*std::polar(1.,tau*(i%8)/8);
            if(i%8||i<2056)continue;
            offset+=std::remainder(std::arg(timing)*8/tau-offset,8.);
            const double at=i-1024+offset;
            if(at<8||at+1>=integrated.size())continue;
            int j=int(at);
            z.push_back((integrated[j]-integrated[j-8])*(j+1-at)+(integrated[j+1]-integrated[j-7])*(at-j));
        }
        // Track residual carrier phase modulo pi with a sliding square-law pilot.
        std::vector<double> soft;
        IQ pilot=0;
        double angle=0;
        for(int i=-48;i<int(z.size());i++){
            if(i+48<int(z.size()))pilot+=z[i+48]*z[i+48];
            if(i>=48)pilot-=z[i-48]*z[i-48];
            if(i<0)continue;
            angle+=std::remainder(std::arg(pilot)/2-angle,tau/2);
            soft.push_back((z[i]*std::polar(1.,-angle)).real());
        }
        int best=0,start=0;
        for(int i=0;i+symbols<=int(soft.size());i++){
            if(base+i-last<symbols-4)continue;
            int score=0;
            for(int j=0;j<64;j++){
                const int bit=(syncWord>>(63-j))&1;
                for(int k=0;k<2;k++)score+=((soft[i+162*j+k]>0)==bit)?1:-1;
            }
            if(std::abs(score)>std::abs(best)){best=score;start=i;}
        }
        if(std::abs(best)<86)return;
        auto frame=decode(soft.data()+start,best>0?1:-1);
        last=base+start;
        printf("%.1f %d ",hz,64+std::abs(best)/2);
        for(auto v:frame)printf("%02x",v);
        putchar('\n');fflush(stdout);
    }
public:
    void feed(IQ sample){
        samples.push_back(sample);
        if(samples.size()==rate*10){
            search();
            samples.erase(samples.begin(),samples.begin()+rate);
            base+=1200;
        }
    }
};

int main(int argc,char**argv){
#ifdef _WIN32
    _setmode(_fileno(stdin),_O_BINARY);
#endif
    if(argc!=2||sampleRate<rate)return 1;
    const double shift=std::strtod(argv[1],nullptr);
    IQ osc=1,step=std::polar(1.,-tau*shift/sampleRate),sum=0;
    int clock=0;
    Samples input;
    Channel channel;
    float data[4096];
    while(input.read(data,4096)){
        for(int i=0;i<4096;i+=2){
            IQ sample=IQ(data[i],data[i+1])*osc;
            osc*=step;
            int left=sampleRate-clock;
            if(left<=rate){
                channel.feed((sum+double(left)*sample)/double(sampleRate));
                sum=double(rate-left)*sample;
                clock=rate-left;
            }else{sum+=double(rate)*sample;clock+=rate;}
        }
        osc/=std::abs(osc);
    }
}
