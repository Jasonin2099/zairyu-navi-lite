// Client-side .ics export of procedure deadlines (no server involved).
(function(root){
  function ymd(d){return d.toISOString().slice(0,10).replace(/-/g,"")}
  function escTxt(s){return String(s).replace(/[\\;,]/g,function(c){return"\\"+c}).replace(/\n/g,"\\n")}
  // RFC 5545 3.1: content lines SHOULD NOT exceed 75 octets; longer ones continue on lines that start with
  // a space. Count UTF-8 bytes (Japanese titles are 3 bytes a character) and never split a character.
  function bytes(c){var n=c.codePointAt(0);return n<0x80?1:n<0x800?2:n<0x10000?3:4}
  function fold(line){
    var out=[],cur="",len=0,max=75;
    for(var ch of line){var b=bytes(ch);if(len+b>max){out.push(cur);cur=" ";len=1;max=75}cur+=ch;len+=b}
    out.push(cur);return out.join("\r\n");
  }
  function build(items,stamp){
    var out=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//zairyu-navi-lite//EN","CALSCALE:GREGORIAN"];
    items.forEach(function(it,i){
      var end=new Date(it.date);end.setUTCDate(end.getUTCDate()+1); // UTC: a DST change must not move the end date
      out.push("BEGIN:VEVENT","UID:"+it.id+"-"+ymd(it.date)+"@zairyu-navi-lite","DTSTAMP:"+stamp,
        "DTSTART;VALUE=DATE:"+ymd(it.date),"DTEND;VALUE=DATE:"+ymd(end),"SUMMARY:"+escTxt(it.title),
        "DESCRIPTION:"+escTxt(it.url),"BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+escTxt(it.title),"TRIGGER:-P7D","END:VALARM","END:VEVENT");
    });
    out.push("END:VCALENDAR");return out.map(fold).join("\r\n")+"\r\n";
  }
  root.ZLics={build:build,fold:fold};
  if(typeof module!=="undefined")module.exports={build:build,fold:fold};
})(typeof window!=="undefined"?window:globalThis);
