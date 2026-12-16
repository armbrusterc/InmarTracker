// One reassembled P-channel ACARS text per line, hex encoded in both directions.
#include <iostream>
#include <string>
#include <memory>
#include <libacars/arinc.h>
#include <libacars/adsc.h>
#include <libacars/cpdlc.h>
#include <libacars/version.h>

static std::string decode(const std::string &line){
    if(line.empty() || line.size()>4096 || line.size()%2)return "skip";
    const std::string digits="0123456789abcdef";
    std::string text;
    for(size_t i=0;i<line.size();i+=2){
        auto hi=digits.find(line[i]),lo=digits.find(line[i+1]);
        if(hi==std::string::npos||lo==std::string::npos||(!hi&&!lo))return "skip";
        text.push_back(char(hi*16+lo));
    }
    while(!text.empty() && (text.back()=='\r'||text.back()=='\n'))text.pop_back();
    auto destroy=la_proto_tree_destroy;
    std::unique_ptr<la_proto_node,decltype(destroy)> tree(la_arinc_parse(text.c_str(),LA_MSG_DIR_GND2AIR),destroy);
    if(!tree)return "skip";
    auto *header=la_proto_tree_find_arinc(tree.get());
    if(!header || !header->data)return "skip";
    const auto *msg=static_cast<la_arinc_msg *>(header->data);
    if(!msg->crc_ok)return "crc";
    auto *ads=la_proto_tree_find_adsc(tree.get());
    auto *cp=la_proto_tree_find_cpdlc(tree.get());
    std::string kind;
    if(ads && ads->data){
        auto *payload=static_cast<la_adsc_msg_t *>(ads->data);
        if(payload->err || !payload->tag_list)return "invalid";
        kind="ADS-C";
    }else if(cp && cp->data){
        auto *payload=static_cast<la_cpdlc_msg *>(cp->data);
        if(payload->err || !payload->data)return "invalid";
        kind="CPDLC";
    }else return "skip";
    auto *out=la_proto_tree_format_text(nullptr,tree.get());
    if(!out)return "invalid";
    std::string result=kind+" ";
    for(size_t i=0;i<out->len && i<8192;i++){
        unsigned char c=out->str[i];
        result+=digits[c>>4];
        result+=digits[c&15];
    }
    la_vstring_destroy(out,true);
    return result;
}
int main(){
    std::cout<<"libacars "<<LA_VERSION<<std::endl;
    std::string line;
    while(std::getline(std::cin,line))std::cout<<decode(line)<<std::endl;
}
