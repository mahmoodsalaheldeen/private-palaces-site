// The reference bitmap is never edited. Swapped facade crops and roof masks
// implement the owner's corrected Classic / Neoclassic mapping.
export const STYLE_PORTRAITS16=Object.freeze({
 modern:{x:273,y:597,w:741,h:1257,wordSize:94,roof:'M0 561 L36 561 L37 544 L184 544 L192 561 L207 561 L208 477 L469 477 L470 534 L582 534 L605 502 L664 502 L665 503 L666 502 L740 502 L741 502 L741 1257 L0 1257 Z'},
 classic:{x:1098,y:597,w:741,h:1257,wordSize:91,roof:'M0 663 L1 666 L3 665 L8 671 L9 545 L10 544 L50 544 L51 525 L61 525 L62 526 L63 525 L68 525 L69 527 L74 527 L75 525 L80 525 L83 531 L87 535 L88 537 L89 537 L90 521 L92 517 L93 517 L94 515 L95 516 L97 516 L99 517 L100 505 L101 505 L102 517 L103 517 L105 519 L227 519 L229 517 L234 517 L235 516 L236 517 L238 515 L239 515 L240 474 L243 470 L245 470 L247 468 L249 468 L250 469 L263 469 L264 468 L268 468 L269 469 L270 468 L272 468 L273 469 L275 469 L276 468 L280 468 L281 469 L287 469 L288 468 L289 469 L290 468 L344 468 L345 469 L346 468 L347 469 L349 468 L350 469 L351 468 L352 469 L361 469 L362 468 L363 469 L365 469 L366 468 L367 469 L371 469 L372 468 L377 468 L378 469 L386 469 L387 468 L404 468 L406 470 L422 470 L423 469 L458 469 L459 468 L475 468 L476 469 L492 469 L494 466 L496 466 L497 470 L499 470 L500 471 L501 517 L502 517 L506 520 L535 520 L536 519 L538 520 L546 520 L547 519 L566 519 L567 520 L569 519 L571 520 L573 520 L574 519 L581 519 L582 520 L590 520 L591 519 L596 519 L597 520 L640 520 L641 519 L642 520 L645 520 L646 521 L647 549 L679 549 L682 547 L729 547 L730 549 L733 550 L734 655 L736 655 L737 653 L739 652 L740 592 L741 592 L741 1257 L0 1257 Z'},
 neoclassic:{x:1934,y:597,w:741,h:1257,wordSize:80,roof:'M0 529 L54 529 L58 534 L68 534 L69 529 L84 529 L86 525 L93 525 L94 524 L104 524 L105 525 L107 524 L154 524 L155 497 L157 497 L158 498 L160 498 L161 497 L236 497 L237 476 L430 476 L431 475 L438 475 L439 476 L493 476 L494 475 L495 476 L503 476 L504 498 L586 498 L587 525 L621 525 L622 524 L654 524 L656 527 L658 527 L659 528 L668 528 L669 527 L671 528 L672 534 L684 534 L685 535 L695 535 L697 533 L698 533 L702 530 L740 530 L741 530 L741 1257 L0 1257 Z'}
});
const escapeStyle16=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function stylePortraitMarkup(style,source){
 const f=STYLE_PORTRAITS16[style?.id];if(!f)return'';
 const id='style-roof-v16-'+style.id,sky='style-sky-v16-'+style.id,name=escapeStyle16(style.name),href=escapeStyle16(source);
 const image=`href="${href}" x="${-f.x}" y="${-f.y}" width="3004" height="2177"`;
 const text=(classes,extra='')=>`<text class="${classes}" x="370.5" y="294" text-anchor="middle" direction="rtl" font-size="${f.wordSize}" font-weight="600" ${extra}>${name}</text>`;
 return `<svg class="style-art style-art-v16" data-style-portrait="${style.id}" data-name-motion="rise-settle-fade" style="--style-word-size:${f.wordSize}px" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f.w} ${f.h}" role="img" aria-label="${name}"><defs><linearGradient id="${sky}" x1="0" y1="0" x2="1" y2=".2"><stop offset="0" stop-color="#ced9df"/><stop offset="1" stop-color="#87a9b8"/></linearGradient><clipPath id="${id}"><path d="${f.roof}"/></clipPath></defs><image class="style-background" ${image}/><rect class="style-clean-sky" x="0" y="0" width="741" height="615" fill="url(#${sky})"/><g class="style-name-layer-v16" aria-hidden="true">${text('style-word-v16 style-word-echo-v16 style-echo-three-v16','data-trail="3"')}${text('style-word-v16 style-word-echo-v16 style-echo-two-v16','data-trail="2"')}${text('style-word-v16 style-word-echo-v16 style-echo-one-v16','data-trail="1"')}${text('style-sky-word style-word-v16 style-word-main-v16')}</g><image class="style-foreground" ${image} clip-path="url(#${id})"/><text class="style-fixed-name-v16" x="370.5" y="1152" text-anchor="middle" direction="rtl" aria-hidden="true">${name}</text></svg>`;
}
const styleReplayTimers16=new WeakMap();
// Call after selection re-renders, and on genuine pointer/focus entry. This
// restarts a single cycle even when the card was already selected previously.
export function replayStylePortrait(card){
 if(!card?.classList)return false;
 const previous=styleReplayTimers16.get(card);if(previous)clearTimeout(previous);
 card.classList.remove('is-word-playing');card.getBoundingClientRect?.();card.classList.add('is-word-playing');
 const timer=setTimeout(()=>{card.classList.remove('is-word-playing');styleReplayTimers16.delete(card)},4000);
 styleReplayTimers16.set(card,timer);return true;
}
