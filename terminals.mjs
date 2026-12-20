// SPDX-License-Identifier: GPL-3.0-only
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'

const fields=['mes','name','mmsi','imo','callsign','source']
function mesID(input){
 if(typeof input!=='string'||!/^(?:0x)?[a-f0-9]{6}$/i.test(input.trim()))throw Error('MES ID must contain six hexadecimal digits.')
 const id=input.trim().slice(-6).toUpperCase()
 if(id==='000000'||id==='FFFFFF')throw Error('Invalid terminal address.')
 return id
}
function mapping(row,method){
 const result={method}
 for(const key of fields.slice(1)){
  const text=row[key]??''
  if(typeof text!=='string'||text.length>96||/[\x00-\x1f\x7f]/.test(text))throw Error('Invalid '+key+'. Use plain text.')
  result[key]=text.trim()
 }
 result.callsign=result.callsign.toUpperCase()
 if(result.mmsi&&!/^\d{9}$/.test(result.mmsi))throw Error('MMSI must have nine digits.')
 if(result.imo&&!/^\d{7}$/.test(result.imo))throw Error('IMO must have seven digits.')
 if(result.callsign&&!/^[A-Z0-9 /-]{1,16}$/.test(result.callsign))throw Error('Invalid call sign.')
 if(!result.name&&!result.mmsi&&!result.imo&&!result.callsign)throw Error('Enter a vessel name or identifier.')
 return result
}

// One CSV record per line. Double quotes protect commas and doubled quotes.
function csvLine(line){
 const out=[]
 const token=/(?:"((?:[^"]|"")*)"|([^",]*))(?:,|$)/y
 let start=0
 do{
  token.lastIndex=start
  const match=token.exec(line)
  if(!match)throw Error('Invalid CSV quoting.')
  out.push(match[1]!=null?match[1].replaceAll('""','"'):match[2])
  start=token.lastIndex
 }while(start<line.length)
 if(line.endsWith(','))out.push('')
 return out
}
export function parseMappings(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw)>1048576)throw Error('Select a CSV or JSON file up to 1 MiB.')
 const text=raw.trim()
 let rows
 if(text.startsWith('[')){
  try{rows=JSON.parse(text)}catch{throw Error('Invalid JSON array.')}
 }else{
  const lines=text.split(/\r?\n/).filter(line=>line.trim())
  const keys=csvLine(lines.shift()||'').map(x=>x.trim().toLowerCase())
  if(!keys.includes('mes')||keys.some(k=>!fields.includes(k))||new Set(keys).size!==keys.length)throw Error('Use CSV headers mes,name,mmsi,imo,callsign,source.')
  rows=lines.map((line,i)=>{
   const values=csvLine(line)
   if(values.length!==keys.length)throw Error('Wrong column count on CSV record '+(i+1))
   return Object.fromEntries(keys.map((key,j)=>[key,values[j]]))
  })
 }
 if(!rows.length||rows.length>2000)throw Error('Import 1 to 2,000 mappings at a time.')
 const seen=new Set()
 return rows.map((row,i)=>{
  try{
   if(!row||Object.keys(row).some(k=>!fields.includes(k)))throw Error('Unknown mapping field.')
   const mes=mesID(row.mes)
   if(seen.has(mes))throw Error('Duplicate MES ID '+mes)
   seen.add(mes)
   return {mes,vessel:mapping(row,'Import')}
  }catch(e){throw Error('Record '+(i+1)+' · '+e.message)}
 })
}

export function terminalRegistry(file){
 if(file!==':memory:')fs.closeSync(fs.openSync(file,'a',0o600))
 const db=new DatabaseSync(file)
 db.exec(`
  CREATE TABLE IF NOT EXISTS terminals(
   number INTEGER PRIMARY KEY, mes TEXT UNIQUE NOT NULL, first INTEGER, last INTEGER,
   polls INTEGER DEFAULT 0, confirmations INTEGER DEFAULT 0, assignments INTEGER DEFAULT 0,
   total INTEGER DEFAULT 0, vessel TEXT, revision INTEGER DEFAULT 0);
  CREATE INDEX IF NOT EXISTS latest ON terminals(last DESC);
  CREATE TABLE IF NOT EXISTS events(
   id INTEGER PRIMARY KEY,mes TEXT,time INTEGER,frame INTEGER,type TEXT,name TEXT,
   les TEXT,frequency INTEGER,bytes INTEGER);
  CREATE INDEX IF NOT EXISTS history ON events(mes,id DESC);
  CREATE TABLE IF NOT EXISTS stations(mes TEXT,les TEXT,PRIMARY KEY(mes,les));
 `)
 const find=db.prepare('SELECT * FROM terminals WHERE mes=?')
 const create=db.prepare('INSERT OR IGNORE INTO terminals(mes) VALUES(?)')
 const count=db.prepare('UPDATE terminals SET first=coalesce(first,?),last=?,total=total+1,polls=polls+?,confirmations=confirmations+?,assignments=assignments+? WHERE mes=? RETURNING number')
 const add=db.prepare('INSERT INTO events(mes,time,frame,type,name,les,frequency,bytes) VALUES(?,?,?,?,?,?,?,?)')
 const trim=db.prepare('DELETE FROM events WHERE mes=? AND id<=(SELECT id FROM events WHERE mes=? ORDER BY id DESC LIMIT 1 OFFSET 150)')
 const station=db.prepare('INSERT OR IGNORE INTO stations VALUES(?,?)')
 const assign=db.prepare('UPDATE terminals SET vessel=?,revision=revision+1 WHERE mes=?')
 const unpack=row=>({...row,vessel:row.vessel?JSON.parse(row.vessel):null})
 function transaction(job){
  db.exec('BEGIN IMMEDIATE')
  try{const result=job();db.exec('COMMIT');return result}
  catch(e){db.exec('ROLLBACK');throw e}
 }
 function record(mes,row,les,frequency){
  return transaction(()=>{
   create.run(mes)
   const {type,time,frame,name,bytes}=row
   const {number}=count.get(time,time,+(type==='A3'),+(type==='A8'),+(type==='83'),mes)
   station.run(mes,les)
   add.run(mes,time,frame,type,name,les,frequency??null,bytes)
   trim.run(mes,mes)
   return number
  })
 }
 function request(input){
  const {mode}=input
  if(mode==='list'){
   const q=String(input.query??'').trim().slice(0,96)
   const where=q?" WHERE instr(lower(mes||' S'||number||' '||coalesce(vessel,'')),lower(?))>0":''
   const args=q?[q]:[]
   const offset=Number.isSafeInteger(input.offset)&&input.offset>=0?input.offset:0
   // Whitelist SQL expressions before ordering the entire filtered registry.
   const columns={RX:'last',ID:'number',MES:'mes',Packets:'total',Polls:'polls',Conf:'confirmations',Assigned:'assignments',
    Vessel:"coalesce(json_extract(vessel,'$.name'),json_extract(vessel,'$.callsign'),json_extract(vessel,'$.mmsi'),json_extract(vessel,'$.imo')) COLLATE NOCASE"}
   const field=Object.hasOwn(columns,input.sort)?columns[input.sort]:'last'
   const order=input.dir===1?'ASC':'DESC'
   const rows=db.prepare('SELECT * FROM terminals'+where+' ORDER BY '+field+' '+order+' NULLS LAST,number LIMIT 50 OFFSET ?').all(...args,offset)
   return {rows:rows.map(unpack),total:db.prepare('SELECT count(*) AS n FROM terminals'+where).get(...args).n}
  }
  if(mode==='preview'||mode==='import'){
   const entries=parseMappings(input.text)
   return transaction(()=>{
    const conflicts=[],samples=[]
    let added=0,unchanged=0
    for(const {mes,vessel} of entries){
     const old=find.get(mes)
     if(old?.vessel){
      const prev=JSON.parse(old.vessel)
      if(fields.slice(1).every(k=>vessel[k]===prev[k]))unchanged++
      else conflicts.push(mes)
      continue
     }
     added++
     if(samples.length<4)samples.push({mes,...vessel})
     if(mode==='import'){create.run(mes);assign.run(JSON.stringify(vessel),mes)}
    }
    return {added,unchanged,conflicts,samples}
   })
  }
  const mes=mesID(input.mes)
  if(mode==='detail'){
   const row=find.get(mes)
   if(!row)throw Error('Terminal not found.')
   return {...unpack(row),stations:db.prepare('SELECT les FROM stations WHERE mes=? ORDER BY les').all(mes).map(r=>r.les),
    events:db.prepare('SELECT * FROM events WHERE mes=? ORDER BY id DESC LIMIT 150').all(mes)}
  }
  if(mode!=='save'&&mode!=='unlink')throw Error('Unknown registry action.')
  const vessel=mode==='save'?JSON.stringify(mapping(input,'Manual')):null
  return transaction(()=>{
   const old=find.get(mes)
   if((old?.revision??0)!==input.revision||(!old&&mode==='unlink'))throw Error('Mapping changed. Reopen the editor before saving.')
   create.run(mes)
   assign.run(vessel,mes)
   return unpack(find.get(mes))
  })
 }
 return {request,record,close:()=>db.close()}
}
