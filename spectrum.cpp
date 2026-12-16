#include "samples.h"
#include <cmath>
#include <complex>
#include <cstdio>
#include <numbers>
#include <algorithm>
#ifdef _WIN32
#include <io.h>
#include <fcntl.h>
#endif
using C=std::complex<float>;

constexpr float tau=2*std::numbers::pi_v<float>;
int main(){
#ifdef _WIN32
  _setmode(_fileno(stdin),_O_BINARY);
  _setmode(_fileno(stdout),_O_BINARY);
#endif
  const int N=setting("INMAR_FFT",4096);
  if(N<1024||N>65536||(N&(N-1)))return 2;
  const int frames=std::max(1,int(std::round(double(sampleRate)/N/24)));
  std::vector<C> x(N),roots(N);
  std::vector<float> w(N),power(N),iq(2*N);
  float norm=0;
  Samples samples;
  for(int i=0;i<N;i++){
    roots[i]=std::polar(1.f,-tau*i/N);
    w[i]=.5f-.5f*roots[i].real();
    norm+=w[i];
  }
  while(true){
    std::fill_n(power.data(),N,0.f);
    for(int f=0;f<frames;f++){
      if(!samples.read(iq.data(),iq.size()))return 0;
      C mean{};
      for(int i=0;i<N;i++)mean+=C(iq[2*i],iq[2*i+1]);
      mean/=N;
      for(int i=0,j=0;i<N;i++){
        x[j]=(C(iq[2*i],iq[2*i+1])-mean)*w[i];
        int k=N/2;
        while(k && (j&k)){j^=k;k>>=1;}
        j|=k;
      }
      for(int m=2;m<=N;m*=2)
        for(int i=0;i<N;i+=m)
          for(int j=0;j<m/2;j++){
            C &a=x[i+j],&b=x[i+j+m/2],t=b*roots[j*N/m];
            b=a-t;a+=t;
          }
      for(int i=0;i<N;i++)power[i^N/2]+=std::norm(x[i]);
    }
    for(auto &p:power)p=10*std::log10(1e-14f+p/(frames*norm*norm));
    if(fwrite(power.data(),sizeof(float),N,stdout)!=N)return 1;
    fflush(stdout);
  }
}
