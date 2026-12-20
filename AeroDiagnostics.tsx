// SPDX-License-Identifier: GPL-3.0-only
import {aeroHealth} from './health.mjs'
import {Drift} from './Drift'
import React from 'react'
import {Box,Facts} from './StdcPanels'

const units=channels=>channels.reduce((n,c)=>n+c.count,0)
export function AeroHeader({s,send}){
 const a=s.aero??{}, channels=a.channels??[]
 const live=channels.filter(c=>c.live).length
 const last=Math.max(0,...channels.map(c=>c.last))
 const status=!s.active?'Receiver idle':a.error||(!channels.length?'No P channels in band':live?'Receiving Aero':'Searching for Aero')
 return <section className="sn-hero" aria-label="Aero status">
  <div><small>AVIATION · INMARSAT AERO</small><h2>Aero</h2>
   <div>Channel assignments, aircraft and data link traffic.</div></div>
  <div className="sn-feed">
   <span className="sn-dot" data-listening={!!s.active&&!!live&&!a.error}/><b>{status}</b>
   <small>{s.hz/1e6} MHz · {live}/{channels.length} live P · {units(channels)} valid units</small>
   <small>{a.cTotal??0} C · {a.tTotal??0} T assignments{last>0&&' · Last unit '+new Date(last).toISOString().slice(11,19)+' UTC'}</small>
  </div>
  {!!s.homeHz&&<button disabled={s.switching} onClick={()=>send('return')}>Return to {s.homeHz/1e6} MHz</button>}
 </section>
}
export function AeroDiagnostics({s,send}){
 const a=s.aero??{}, d=a.diagnostics??{}, channels=a.channels??[], f=s.fansStats??{}, v=s.voiceStats??{}
 const health=aeroHealth(a,s.status==='Receiving')
 return <>
 <Box id="aeroDiag" tools={<small data-health={health.level}>{health.label}</small>}>
  <Facts entries={[
   ['Last unit',health.age===null?'—':health.age+'s ago'],['RX offset',a.offset==null?'—':a.offset+' Hz'],
   ['Workers',a.workers??0],['Live P',channels.filter(c=>c.live).length],
   ['Confirmed P',channels.filter(c=>c.confirmed).length],['Valid units',units(channels)],
   ...[600,1200,10500].map(rate=>[rate+' bps',units(channels.filter(c=>c.rate===rate))]),
   ['Tables',d.tables??0],['ACARS',d.acars??0],['Data',d.data??0],
   ['C grants',a.cTotal??0],['T grants',a.tTotal??0],
   ['Tests queued',s.autoAero?.enabled?s.autoAero.queued??0:'Off']
  ]}/>
  <Drift s={s} send={send}/>
  {a.error&&<p>{a.error}</p>}
 </Box>
 <Box id="fansDiag" tools={<small>Session · {s.libacars}</small>}>
  <Facts entries={[
   ['Submitted',f.submitted],['Pending',f.pending],['ADS-C',f['ADS-C']],['CPDLC',f.CPDLC],
   ['Skipped',f.skip],['CRC failures',f.crc],['Invalid',f.invalid],['Dropped',f.dropped],['Worker losses',f.lost]
  ]}/>
 </Box>
 <Box id="voiceDiag" tools={<small>Session · {!s.available?'Disabled':v.active?'Monitoring':'Idle'}</small>}>
  <Facts entries={[['Sessions',v.sessions],['Blocks sent',v.sent],['Discarded',v.discarded],['RX overruns',v.overruns]]}/>
 </Box>
 </>
}
