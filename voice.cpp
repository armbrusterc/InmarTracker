#include <algorithm>
#include <cstdio>
#include <string_view>
#include <cstdlib>
#include "subband.h"
#include "voice/ambe_decoder.h"
#include "jaero_demod.h"
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
extern "C" { double oqpsk_lockingbw=6000; }

void audio(const uint8_t *frame,int n,int,void *context){
    if(n!=AmbeDecoder::kFrameBytes)return;
    int16_t pcm[AmbeDecoder::kPcmSamples];
    if(static_cast<AmbeDecoder*>(context)->decode(frame,pcm)>3)return;
    double energy=0;
    for(double x:pcm)energy+=x*x;
    if(energy>18000.*18000*AmbeDecoder::kPcmSamples)return;
    fwrite(pcm,1,sizeof pcm,stdout);
    fflush(stdout);
}
int main(int argc,char**argv){
#ifdef _WIN32
    _setmode(_fileno(stdin),_O_BINARY);
    _setmode(_fileno(stdout),_O_BINARY);
#endif
    if(argc==2&&std::string_view(argv[1])=="--self-test"){
        AmbeDecoder codec;
        uint8_t frame[12]={};
        audio(frame,12,0,&codec);
        return 0;
    }
    if(argc!=3)return 1;
    int center=atoi(argv[1]),carrier=atoi(argv[2]);
    Subband front(carrier-center);
    Ddc ddc(480000,0,48000,9000);
    std::vector<double> band;
    AmbeDecoder codec;
    auto demod=jaero_oqpsk_cont_create(ddc.outputRate(),8400,carrier,nullptr,nullptr);
    if(!demod)return 2;
    jaero_oqpsk_cont_set_voice_callback(demod,audio,&codec);
    Samples samples;
    float data[32768];
    std::vector<double> iq;
    while(samples.read(data,32768)){
        iq.clear();
        front.process(data,16384,band);
        ddc.process(band.data(),band.size()/2,iq);
        jaero_oqpsk_cont_feed_iq(demod,iq.data(),iq.size()/2);
    }
    jaero_oqpsk_cont_destroy(demod);
}
