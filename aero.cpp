#include <cstdio>
#include <cstring>
#include <string_view>
#include <cstdlib>
#include <algorithm>
#include <memory>
#include "subband.h"
#include "jaero_demod.h"
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif

// The JAERO callback also admits zero padding. Independently validate each SU.
bool valid(const uint8_t *p){
    uint16_t crc=0xffff;
    for(int i=0;i<10;i++){
        crc^=p[i];
        for(int j=0;j<8;j++)crc=(crc>>1)^((crc&1)?0x8408:0);
    }
    return uint16_t(~crc)==(p[10]|(p[11]<<8));
}
void decoded(const uint8_t *p,int n,int hz,void*){
    if(n!=12||!valid(p))return;
    int rx=0;
    if(p[0]>=0x31 && p[0]<=0x34){
        int channel=((p[6]&127)<<8)|p[7];
        if(channel)rx=1510000000+2500*channel;
    }
    printf("%d %u %d %d %d\n",hz,unsigned(p[0]),rx,rx?p[4]:0,rx?p[6]>>7:0);
    if(p[0]==2||p[0]==5||p[0]==11||p[0]==12){
        printf("TABLE %d %u",hz,unsigned(p[0]));
        for(int i=2;i<10;i++)printf(" %u",unsigned(p[i]));
        printf("\n");
    }
    fflush(stdout);
}
// Hex keeps multiline packet text out of the line-oriented worker protocol.
void packet(int hz,const jaero_acars_msg *m,void*){
    auto hex=[](const void* data,int n){
        for(int i=0;i<n;i++)printf("%02x",static_cast<const unsigned char*>(data)[i]);
    };
    printf("MSG %d %d ",hz,m->nonacars);
    hex(m->label,int(strlen(m->label)));
    printf(" ");
    hex(m->text,std::min(m->text_len,2048));
    printf(" %06X ",unsigned(m->aes_id));
    hex(m->reg,int(strlen(m->reg)));
    printf("\n");
    fflush(stdout);
}
struct Channel{
    Ddc filter;
    std::vector<double> out;
    jaero_pmsk_demod_t *msk=nullptr;
    jaero_oqpsk_cont_demod_t *oq=nullptr;
    Channel(int hz,int rate,int center):filter(480000,hz-center,48000,rate==10500?21000:6000){
        if(rate==10500){
            oq=jaero_oqpsk_cont_create(48000,rate,hz,nullptr,nullptr);
            jaero_oqpsk_cont_set_acars2_callback(oq,packet,nullptr);
            jaero_oqpsk_cont_set_decoded_callback(oq,decoded,nullptr);
        }else{
            msk=jaero_pmsk_create(48000,rate,hz,nullptr,nullptr);
            jaero_pmsk_set_acars2_callback(msk,packet,nullptr);
            jaero_pmsk_set_decoded_callback(msk,decoded,nullptr);
        }
    }
    void feed(const std::vector<double>& input){
        out.clear();
        filter.process(input.data(),input.size()/2,out);
        if(oq)jaero_oqpsk_cont_feed_iq(oq,out.data(),out.size()/2);
        if(msk)jaero_pmsk_feed_iq(msk,out.data(),out.size()/2);
    }
    ~Channel(){
        if(oq)jaero_oqpsk_cont_destroy(oq);
        if(msk)jaero_pmsk_destroy(msk);
    }
};
struct Bank{
    Subband front;
    std::vector<double> iq;
    std::vector<std::unique_ptr<Channel>> channels;
    Bank(int center,int tune,int argc,char**argv):front(center-tune){
        for(int i=2;i+1<argc;i+=2){
            int hz=atoi(argv[i]);
            if(std::abs(hz-center)<140000)
                channels.push_back(std::make_unique<Channel>(hz,atoi(argv[i+1]),center));
        }
    }
    void feed(float* data,int n){
        if(channels.empty())return;
        iq.clear();
        front.process(data,n,iq);
        for(auto &ch:channels)ch->feed(iq);
    }
};
int main(int argc,char**argv){
#ifdef _WIN32
    _setmode(_fileno(stdin),_O_BINARY);
#endif
    if(argc==2 && std::string_view(argv[1])=="--self-test"){
        uint8_t su[]={0x32,0,0,0,42,0,0xb6,0xe2,0,0,0xa0,0x7f};
        decoded(su,12,1545110000,nullptr);
        su[7]^=1;
        decoded(su,12,1545110000,nullptr);
        return 0;
    }
    if(argc<4)return 1;
    int tune=atoi(argv[1]);
    // The launcher groups nearby channels into one 300 kHz passband.
    int low=atoi(argv[2]),high=low;
    for(int i=4;i+1<argc;i+=2){
        low=std::min(low,atoi(argv[i]));
        high=std::max(high,atoi(argv[i]));
    }
    if(high-low>240000)return 2;
    Bank bank(low+(high-low)/2,tune,argc,argv);
    Samples samples;
    float data[32768];
    while(samples.read(data,32768)){
        bank.feed(data,16384);
    }
}
extern "C" { double oqpsk_lockingbw = 6000.0; }
