/* Event opening controls, Myanmar time (UTC+06:30). */
(function(){
 const cfg=window.FAIR_CONFIG, c=cfg.eventControl||{};
 const normalize=raw=>({ended:raw?.ended===true,live:raw?.ended!==true&&(raw?raw.live===true:c.defaultLive===true),startAt:raw&&Object.prototype.hasOwnProperty.call(raw,'startAt')?(Number.isSafeInteger(raw.startAt)?raw.startAt:null):(c.startAt??null)});
 const format=ms=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true}).format(ms);
 const inputValue=ms=>ms===null?'':new Date(ms+390*60000).toISOString().slice(0,16);
 const parseInput=value=>{if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw Error('Enter a valid date and time.');const ms=Date.parse(value+':00+06:30');if(!Number.isSafeInteger(ms)||inputValue(ms)!==value)throw Error('Enter a valid date and time.');return ms};
 const dateLabel=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(c.date+'T00:00:00Z'));
 const remaining=(ms,now=Date.now())=>{let s=Math.max(0,Math.ceil((ms-now)/1000));return [Math.floor(s/86400),Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60]};
 window.FAIR_EVENT={normalize,format,inputValue,parseInput,dateLabel,remaining};
})();
