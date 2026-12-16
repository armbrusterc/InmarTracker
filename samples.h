#pragma once
#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <string_view>
#include <vector>

inline int setting(const char* key,int fallback){
    const char* value=std::getenv(key);
    return value?std::atoi(value):fallback;
}
inline const int sampleRate=setting("INMAR_RATE",2400000);
class Samples {
    bool floats=setting("INMAR_FLOAT",0);
    std::vector<unsigned char> bytes;
public:
    bool read(float* iq,size_t count){
        if(floats)return fread(iq,sizeof(float),count,stdin)==count;
        bytes.resize(count);
        if(fread(bytes.data(),1,count,stdin)!=count)return false;
        std::transform(bytes.begin(),bytes.end(),iq,[](int x){return (x-127.5f)/128;});
        return true;
    }
};
