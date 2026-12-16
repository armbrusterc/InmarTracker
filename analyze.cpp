// Narrowband measurements from the same unmodified receiver stream as the waterfall.
#include "samples.h"
#include <cmath>
#include <complex>
#include <numbers>
#include <array>
#include <numeric>
#ifdef _WIN32
#include <io.h>
#include <fcntl.h>
#endif
using C=std::complex<float>;
using Vec=std::vector<C>;
constexpr double tau=2*std::numbers::pi;
void fft(Vec& a,bool inverse=false){
    int n=int(a.size());
    for(int i=1,j=0;i<n;i++){
        int k=n/2;
        while(j&k){j^=k;k/=2;}
        j|=k;
        if(i<j)std::swap(a[i],a[j]);
    }
    for(int m=2;m<=n;m*=2){
        Vec w(m/2);
        for(int j=0;j<m/2;j++)w[j]=std::polar(1.f,float((inverse?tau:-tau)*j/m));
        for(int i=0;i<n;i+=m)for(int j=0;j<m/2;j++){
            C& x=a[i+j];C& y=a[i+j+m/2];
            C t=y*w[j];y=x-t;x+=t;
        }
    }
}
void lines(Vec a,double step,bool real=false){
    int n=int(a.size());
    fft(a);
    double total=0;
    for(int i=0;i<n;i++)total+=std::norm(a[i]);
    printf("[");
    for(int k=0;k<3;k++){
        int best=0;float power=0;
        for(int i=0;i<n;i++){
            if(real&&(i>n/2||i*step<100))continue;
            if(std::norm(a[i])>power){power=std::norm(a[i]);best=i;}
        }
        double sum=0;
        for(int j=-3;j<=3;j++)sum+=std::norm(a[(best+j+n)%n]);
        printf("%s[%.2f,%.7f]",k?",":"",(best>n/2?best-n:best)*step,sum/(total+1e-20));
        for(int j=-8;j<=8;j++)a[(best+j+n)%n]=0;
    }
    printf("]");
}
void analyze(const Vec& x,int offset,int width){
    const int n=int(x.size());
    const double step=double(sampleRate)/n;
    int center=int(std::round(offset/step)),size=1024;
    while(size*step<40000)size*=2;
    Vec z(size);
    // Select just the carrier and apply a raised cosine transition.
    double limit=std::clamp(width*.55,1150.,8500.);
    double power=0,weighted=0,noise=0;
    int guard=0;
    for(int i=-size/2;i<size/2;i++){
        double d=std::abs(i*step);
        C v=x[(center+i+n)%n];
        if(d>limit+500&&d<limit+2000){noise+=std::norm(v);guard++;}
        if(d>limit)continue;
        double w=d<limit*.85?1:.5+.5*std::cos((d/limit-.85)*tau/.3);
        z[(i+size)%size]=v*float(w);
        power+=std::norm(v);
        weighted+=i*step*std::norm(v);
    }
    double shift=weighted/(power+1e-20);
    double contrast=10*std::log10((power*step/(2*limit)+1e-20)/(noise/std::max(guard,1)+1e-20));
    fft(z,true);
    Vec mag(size),square(size),fourth(size),lag(size);
    double variance=0;
    for(auto& v:z)v/=float(std::sqrt(power+1e-20));
    int delay=std::max(1,int(size*step/width));
    for(int i=0;i<size;i++){
        float w=.5f-.5f*std::cos(tau*i/size);
        float p=std::norm(z[i]);
        mag[i]=(p-1)*w;
        variance+=double(p-1)*(p-1);
        square[i]=z[i]*z[i]*w;
        fourth[i]=z[i]*z[i]*z[i]*z[i]*w;
        lag[i]=z[i]*std::conj(z[(i+size-delay)%size])*w;
    }
    // Remove the stationary part of the delayed correlation.
    C mean=std::accumulate(lag.begin(),lag.end(),C{})*(2.f/size);
    for(int i=0;i<size;i++)lag[i]-=mean*float(.5-.5*std::cos(tau*i/size));
    printf("{\"step\":%.3f,\"shift\":%.1f,\"contrast\":%.1f,\"variation\":%.3f,\"clock\":",step,shift,contrast,std::sqrt(variance/size));
    lines(mag,step,true);
    printf(",\"lag\":");lines(lag,step);
    printf(",\"second\":");lines(square,step);
    printf(",\"fourth\":");lines(fourth,step);
    puts("}");fflush(stdout);
}
int main(int argc,char** argv){
#ifdef _WIN32
    _setmode(_fileno(stdin),_O_BINARY);
#endif
    if(argc<3||argc%2!=1||sampleRate<1000000||sampleRate>61440000)return 2;
    int n=1;
    while(n<sampleRate*.65&&n<(1<<22))n*=2;
    Samples samples;
    Vec x(n);
    std::vector<float> iq(32768);
    for(int i=0;i<n;i+=16384){
        if(!samples.read(iq.data(),iq.size()))return 1;
        for(int j=0;j<16384;j++)x[i+j]=C(iq[2*j],iq[2*j+1]);
    }
    fft(x);
    for(int i=1;i<argc;i+=2){
        int offset=std::atoi(argv[i]),width=std::atoi(argv[i+1]);
        if(std::abs(double(offset))>sampleRate/2||width<500||width>16000)return 2;
        analyze(x,offset,width);
    }
}
