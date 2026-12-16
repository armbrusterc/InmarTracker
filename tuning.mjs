export const xtrRate=2400000
export const xtrGains=[90,140,190,240,290,340,420]
export const presets={
  xtr:{name:'SMArTee XTR · bridge',rate:xtrRate,gain:190,bw:0},
  rtl_tcp:{name:'RTL_TCP · network',selector:'localhost:1234',rate:xtrRate,gain:197,bw:0,ppm:0},
  plutosdr:{name:'ADALM-Pluto',rate:5000000,gain:300,bw:5000000},
  hackrf:{name:'HackRF',rate:8000000,gain:240,bw:0},
  rtlsdr:{name:'RTL-SDR · USB',rate:xtrRate,gain:190,bw:0}
}
export const defaults={device:'xtr',rate:xtrRate,bw:0,selector:'',agc:false}
export const fftSize=rate=>Math.min(65536,Math.max(4096,2**Math.ceil(Math.log2(rate/600))))
export const binHz=(bin,center,rate=xtrRate)=>center+(bin/fftSize(rate)-.5)*rate
export const toBin=(hz,center,rate=xtrRate)=>Math.round(((hz-center)/rate+.5)*fftSize(rate))
export const span=({rate=xtrRate,bw=0}={})=>Math.min(rate,bw||rate)
export function tuning(q,drivers){
  const device=q.get('device')||'xtr'
  const rate=Number(q.get('rate')??presets[device]?.rate??xtrRate)
  const gain=Number(q.get('gain')),hz=Number(q.get('hz')),bw=Number(q.get('bw')??0)
  const selector=(q.get('selector')||'').trim(),agc=q.get('agc')==='1'
  if(![rate,gain,hz,bw].every(Number.isSafeInteger)||hz<1530000000||hz>1610000000||
     rate<1000000||rate>61440000||bw<0||bw>61440000||gain< -1000||gain>1200)
    throw Error('Check frequency, sample rate, bandwidth and gain')
  if(device==='rtl_tcp'){
    const ppm=Number(q.get('ppm')??0)
    const [host,port='1234',extra]=selector.split(':')
    if(extra!==undefined||host.length>253||!host.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))||
       !/^\d{1,5}$/.test(port)||+port<1||+port>65535)throw Error('Enter an RTL_TCP hostname or IPv4 address with optional port (1–65535)')
    if(rate>3200000||bw||!Number.isInteger(ppm)||Math.abs(ppm)>1000)throw Error('RTL_TCP requires 1–3.2 MS/s, zero RF bandwidth and integer PPM within ±1000')
    return {device,rate,bw,gain,hz,selector,agc,ppm}
  }
  if(device==='xtr'){
    if(rate!==xtrRate||bw||agc||selector||!xtrGains.includes(gain))throw Error('Invalid XTR settings')
  }else{
    if(!drivers.includes(device))throw Error('SoapySDR driver unavailable')
    if(selector&&!/^[a-zA-Z0-9.:_-]{1,120}$/.test(selector))throw Error('Provide a device serial or Pluto URI')
    if(device==='plutosdr'&&selector&&!/^(usb|ip):.+/.test(selector))throw Error('Pluto URI must start with usb: or ip:')
  }
  return {device,rate,bw,gain,hz,selector,agc}
}
export function startPath(s,hz=s.hz){
  return 'start?'+new URLSearchParams({hz,gain:s.gain,device:s.device,rate:s.rate,bw:s.bw,selector:s.selector,agc:s.agc?'1':'0',ppm:s.ppm??0})
}
