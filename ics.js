// Client-side .ics export of procedure deadlines (no server involved).
(function(root){
  function ymd(d){return d.toISOString().slice(0,10).replace(/-/g,"")}
  // RFC 5545 TEXT: escape \ ; , and newlines. CR / CRLF become LF first so a raw CR never
  // lands in a content line. null / undefined are empty, not the strings "null" / "undefined".
  function escTxt(s){
    if(s==null)return"";
    return String(s).replace(/\r\n?/g,"\n").replace(/[\\;,]/g,function(c){return"\\"+c}).replace(/\n/g,"\\n");
  }
  // UID is not TEXT; drop C0 controls and DEL so CR / LF cannot split the UID: line.
  function escId(s){return String(s==null?"":s).replace(/[\u0000-\u001F\u007F]/g,"")}
  function asDate(d){
    if(d==null||d==="")return null;
    var x=d instanceof Date?new Date(d.getTime()):new Date(d);
    return isNaN(x.getTime())?null:x;
  }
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
    (items||[]).forEach(function(it){
      if(!it)return;
      var start=asDate(it.date);if(!start)return; // skip missing / invalid dates instead of throwing from toISOString()
      var end=new Date(start.getTime());end.setUTCDate(end.getUTCDate()+1); // UTC: a DST change must not move the end date
      out.push("BEGIN:VEVENT","UID:"+escId(it.id)+"-"+ymd(start)+"@zairyu-navi-lite","DTSTAMP:"+stamp,
        "DTSTART;VALUE=DATE:"+ymd(start),"DTEND;VALUE=DATE:"+ymd(end),"SUMMARY:"+escTxt(it.title),
        "DESCRIPTION:"+escTxt(it.url),"BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+escTxt(it.title),"TRIGGER:-P7D","END:VALARM","END:VEVENT");
    });
    out.push("END:VCALENDAR");return out.map(fold).join("\r\n")+"\r\n";
  }
  root.ZLics={build:build,fold:fold};
  if(typeof module!=="undefined")module.exports={build:build,fold:fold};
})(typeof window!=="undefined"?window:globalThis);
