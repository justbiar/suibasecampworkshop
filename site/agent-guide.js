let guide='';
const status=document.getElementById('guide-status'),button=document.getElementById('copy-guide');button.disabled=true;
try{const r=await fetch('/workshop-agent.md');if(!r.ok)throw Error();guide=await r.text();document.getElementById('guide').textContent=guide;button.disabled=false;}catch{document.getElementById('guide').textContent='Could not load the preview. Use the download link above.';}
button.onclick=async()=>{try{await navigator.clipboard.writeText(guide);status.textContent='Copied. Paste this into your AI assistant.';}catch{status.textContent='Copy unavailable. Download the Markdown file instead.';}};
