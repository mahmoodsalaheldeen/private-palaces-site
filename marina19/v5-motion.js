// Odometer-like digit ribbons, inspired by Ehya's statistics page, using only project data.
export function initMotion(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),timers=new Set();
 const later=(fn,ms)=>{const id=setTimeout(()=>{timers.delete(id);fn()},ms);timers.add(id);return id};
 function counter(el){if(el.dataset.counterPlayed)return;el.dataset.counterPlayed='true';const value=String(el.dataset.counter);el.setAttribute('aria-label',value);if(reduced.matches){el.textContent=value;return}el.textContent='';
  [...value].forEach((char,index)=>{if(!/\d/.test(char)){const mark=document.createElement('span');mark.textContent=char;mark.setAttribute('aria-hidden','true');el.append(mark);return}const window=document.createElement('span'),strip=document.createElement('span');window.className='digit-window';window.setAttribute('aria-hidden','true');strip.className='digit-strip';const end=20+Number(char);for(let i=0;i<=end;i++){const digit=document.createElement('span');digit.textContent=String(i%10);strip.append(digit)}window.append(strip);el.append(window);later(()=>{strip.style.transition=`transform ${850+index*95}ms cubic-bezier(.16,.88,.22,1)`;strip.style.transform=`translateY(-${end*1.12}em)`},40+index*32);later(()=>{strip.style.transition='none';strip.style.transform='none';strip.textContent='';const final=document.createElement('span');final.textContent=char;strip.append(final)},1400+index*140)})
 }
 const observer='IntersectionObserver'in window?new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){counter(e.target);observer.unobserve(e.target)}}),{threshold:.45}):null;
 document.querySelectorAll('[data-counter]').forEach(el=>observer?observer.observe(el):counter(el));
 const words=document.querySelector('.word-track');let wordIndex=0;
 function rotateWords(){if(!words||reduced.matches)return;wordIndex++;words.style.transition='transform 650ms cubic-bezier(.22,.85,.18,1)';words.style.transform=`translateY(-${wordIndex*1.45}em)`;if(wordIndex===3)later(()=>{words.style.transition='none';words.style.transform='translateY(0)';wordIndex=0},700)}
 const wordTimer=setInterval(()=>{if(document.visibilityState==='visible')rotateWords()},3200);
 document.addEventListener('pointerdown',event=>{if(reduced.matches)return;const button=event.target.closest('button,.button');if(!button||button.disabled)return;const r=button.getBoundingClientRect(),ripple=document.createElement('span');ripple.className='interaction-ripple';ripple.style.left=`${event.clientX-r.left}px`;ripple.style.top=`${event.clientY-r.top}px`;ripple.setAttribute('aria-hidden','true');button.append(ripple);later(()=>ripple.remove(),650)});
 window.addEventListener('pagehide',()=>{clearInterval(wordTimer);timers.forEach(clearTimeout);observer?.disconnect()},{once:true});
}
