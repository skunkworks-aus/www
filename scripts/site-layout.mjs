// One source for the shared header, footer and site search on every page.
// The list of offers lives here, so the menu, footer, search and homepage all use the same names, order and icons.
//   node scripts/site-layout.mjs          rewrite every page from this file
//   node scripts/site-layout.mjs --check  fail if any page is out of date (used by validate-release.mjs)
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';

const svg=body=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const ICONS={
 browser:svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M6.5 6.5h.01M9.5 6.5h.01"/>'),
 nodes:svg('<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8.5 6h7M7.3 8.2l3.5 7.6M16.7 8.2l-3.5 7.6"/>'),
 laptop:svg('<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2 19h20"/>'),
 shield:svg('<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="m9 12 2 2 4-4"/>'),
 code:svg('<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>'),
 cap:svg('<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5M22 9v6"/>'),
 clipboard:svg('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.5h6V4M8.5 10h7M8.5 14h5"/>'),
};

// The offers, in the order they appear everywhere.
export const OFFERS=[
 {name:'Websites & online presence',short:'Websites',href:'websites.html',icon:'browser',line:'Websites, online shops, bookings and Google listings.',search:'websites website online booking shop ecommerce shopify google domain'},
 {name:'Automation & AI',short:'Automation & AI',href:'automation.html',icon:'nodes',line:'Hand repetitive admin to software, safely.',search:'automation ai admin follow ups enquiries reminders assistant'},
 {name:'Custom software',short:'Custom software',href:'custom-software.html',icon:'code',line:'Quote tools, job trackers, portals and dashboards built for you.',search:'custom software app portal dashboard quote tool job tracker build'},
 {name:'Business IT & Microsoft 365',short:'Business IT',href:'business-it.html',icon:'laptop',line:'Email, files, devices and help when things break.',search:'business it computers email files microsoft 365 google workspace backups wifi'},
 {name:'Security',short:'Security',href:'business-it.html#security',icon:'shield',line:'Two-step sign-in, tested backups and scam awareness.',search:'security scam phishing password backups two-step sign-in'},
 {name:'Training (Skunkworks Academy)',short:'Training',href:'https://www.skunkworksacademy.com/',icon:'cap',line:'Practical IT training for your team.',search:'training academy courses learn staff skills certification'},
];
export const CHECKUP={name:'Free tech check-up',href:'checkup.html',icon:'clipboard',line:'We look at your setup and give you a one-page report with practical next steps.',search:'free tech check-up free checkup check-up review advice report'};
const COMPANY=[['Explore Skunkworks','explore.html','explore journey tour skunkie'],['About','about.html','about us team'],['Join the team','careers/sales.html','join the team careers jobs work sales partner commission apply'],['Questions & answers','services.html#faq','questions faq'],['Forms','forms/','forms form apply application survey business'],['Privacy','privacy.html','privacy data'],['Skunkworks group','about.html#partners','group partners platforms']];
const FAMILY=[['Store','https://store.skunkworksau.com/'],['Academy','https://www.skunkworksacademy.com/'],['Skunkworks Africa','https://skunkworks.africa/']];

const isExternal=href=>/^https?:/.test(href);
const esc=s=>s.replace(/&(?!amp;)/g,'&amp;');
const arrow=href=>isExternal(href)?' ↗':'';

function render(file){
 const prefix=file==='404.html'?'':'../'.repeat(file.split('/').length-1);
 const here=file.replace(/(^|\/)index\.html$/,'$1');
 const url=href=>isExternal(href)?href:prefix+href;
 const current=href=>!isExternal(href)&&!href.includes('#')&&(href===here||href===file)?' aria-current="page"':'';
 const a=(href,text,extra='')=>`<a href="${url(href)}"${extra}${current(href)}>${esc(text)}${arrow(href)}</a>`;
 const offerLink=o=>`<a class="offer-link" href="${url(o.href)}"${current(o.href)}><span class="offer-icon">${ICONS[o.icon]}</span><span><strong>${esc(o.name)}${arrow(o.href)}</strong><small>${o.line}</small></span></a>`;
 const isHome=file==='index.html';
 const header=`<header class="site-header brand-header"><button data-menu-button class="menu-toggle header-icon" aria-expanded="false" aria-controls="site-navigation" aria-label="Open navigation">${svg('<path d="M4 6h16M4 12h16M4 18h16"/>')}</button><a class="brand" href="${url('index.html')}" aria-label="Skunkworks Australia home"><span class="brand-mark"><img src="${url('assets/skunk-mark.png')}" alt=""></span><span><strong>Skunkworks</strong><small>Australia</small></span></a>`
 +`<details class="services-menu header-menu"><summary>Services <span aria-hidden="true">⌄</span></summary><div class="header-panel mega-panel"><h2>What we offer</h2><div class="mega-offers">${OFFERS.map(offerLink).join('')}</div><div class="mega-foot"><a class="mega-checkup" href="${url(CHECKUP.href)}"${current(CHECKUP.href)}><img src="${url('assets/skunkie-head.webp')}" width="44" height="44" alt=""><span><strong>Not sure where to start?</strong><small>Get a free tech check-up</small></span></a><a class="mega-all" href="${url('services.html')}"${current('services.html')}>All services <span aria-hidden="true">→</span></a></div></div></details>`
 +`<details class="header-menu company-menu"><summary>Company <span aria-hidden="true">⌄</span></summary><div class="header-panel">${COMPANY.map(([t,h])=>a(h,t)).join('')}<div class="panel-group">${FAMILY.slice(0,2).map(([t,h])=>a(h,t)).join('')}</div></div></details>`
 +`<div class="header-space"></div><div class="header-tools"><button class="header-icon" type="button" data-open-search aria-label="Search the website">${svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>')}</button><button class="header-icon" type="button" data-theme-toggle aria-label="Switch to light theme" aria-pressed="false">${svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>')}</button><span class="header-divider" aria-hidden="true"></span><a class="header-icon header-account" href="${url('account/')}" data-account-link aria-label="Sign in" title="Sign in">${svg('<circle cx="12" cy="7" r="3.5"/><path d="M4 21v-3a8 8 0 0 1 16 0v3"/>')}<span class="header-account-initial" aria-hidden="true" hidden></span></a><details class="header-ecosystem"><summary class="header-icon" aria-label="Skunkworks ecosystem">${svg('<path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h6v6h-6z"/>')}</summary><div class="header-panel"><h2>Explore Skunkworks</h2><a href="https://www.skunkworksau.com/">Skunkworks Australia</a>${FAMILY.map(([t,h])=>a(h,t)).join('')}</div></details><a class="button header-contact" href="${url('contact.html')}"${current('contact.html')}>Get in touch</a></div>`
 +`<nav data-mobile-menu id="site-navigation" aria-label="Main navigation"><h2>Services</h2>${OFFERS.map(offerLink).join('')}${a(CHECKUP.href,CHECKUP.name)}${a('services.html','All services')}<h2>Company</h2>${a('index.html','Home')}${a('about.html','About')}${a('contact.html','Get in touch')}${a('services.html#faq','Questions')}${a('careers/sales.html','Join the team')}<div class="drawer-group">${FAMILY.map(([t,h])=>a(h,t)).join('')}</div></nav></header>`;
 const ids=isHome?{'services.html#faq':' id="faq"','https://store.skunkworksau.com/':' id="family"','about.html#partners':' id="partners"'}:{};
 const fa=(href,text)=>a(href,text,ids[href]||'');
 const footer=`<footer class="site-footer site-footer-v2"><div class="footer-brand"><a class="brand" href="${url('index.html')}"><img src="${url('assets/skunk-mark.png')}" alt=""><span><strong>Skunkworks</strong><small>Australia</small></span></a><p>Websites, automation and business IT for Australian businesses.</p><p class="footer-local">Remote help Australia-wide, in person by arrangement.</p><p class="footer-contact"><a href="tel:+61493240070">0493 240 070</a><a href="mailto:info@skunkworksau.com">info@skunkworksau.com</a></p></div>`
 +`<div class="footer-col"><h2>Services</h2>${OFFERS.map(o=>fa(o.href,o.short)).join('')}${fa(CHECKUP.href,CHECKUP.name)}${fa('services.html','All services')}</div>`
 +`<div class="footer-col"><h2>Company</h2>${COMPANY.map(([t,h])=>fa(h,t)).join('')}</div>`
 +`<div class="footer-col"><h2>Skunkworks family</h2>${FAMILY.map(([t,h])=>fa(h,t)).join('')}</div>`
 +`<div class="footer-bottom"><span>© 2026 Skunkworks Australia</span><a class="button" href="${url('contact.html')}"${current('contact.html')}>Get in touch</a></div></footer>`;
 const rows=[['Home','index.html','home'],...OFFERS.map(o=>[o.short,o.href,o.search]),[CHECKUP.name,CHECKUP.href,CHECKUP.search],['All services','services.html','all services offers'],...COMPANY.map(([t,h,s])=>[t,h,s]),['Get in touch','contact.html','get in touch call phone email contact help enquire enquiry']];
 const search=`<dialog id="site-search" class="site-search" aria-labelledby="search-title"><div class="search-heading"><h2 id="search-title">Find what you need.</h2><button type="button" class="header-icon" data-close-search aria-label="Close search">×</button></div><label for="site-search-input">Search pages and services</label><input id="site-search-input" type="search" autocomplete="off" placeholder="Try websites, email or admin"><ul id="site-search-results">${rows.map(([t,h,s])=>`<li data-search="${esc(t.toLowerCase())} ${s}"><a href="${url(h)}">${esc(t)}<span aria-hidden="true">${isExternal(h)?'↗':'→'}</span></a></li>`).join('')}</ul><p id="search-empty" hidden><img class="search-shrug" src="${url('assets/skunkie/skunkie-shrug.webp')}" width="80" height="128" alt="" loading="lazy"><span>Nothing found. Try ‘email’ or ‘website’, or <a href="${url('contact.html')}">tell us what you need help with</a>.</span></p></dialog>`;
 const cards=`<div class="offer-grid">${OFFERS.map(o=>`<a class="offer-card" href="${url(o.href)}"><span class="offer-icon">${ICONS[o.icon]}</span><h3>${esc(o.name)}</h3><p>${o.line}</p><span class="offer-more">${isExternal(o.href)?'Visit the Academy ↗':'Explore <span aria-hidden="true">→</span>'}</span></a>`).join('')}<a class="offer-card offer-checkup" href="${url(CHECKUP.href)}"><img src="${url('assets/skunkie-head.webp')}" width="56" height="56" alt=""><h3>Not sure where to start?</h3><p>${CHECKUP.line}</p><span class="offer-more">Get a free tech check-up <span aria-hidden="true">→</span></span></a></div>`;
 const trust=`<div class="trust-strip" aria-label="Our technology partners"><span class="trust-label">Our technology partners</span><ul><li><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M1 1h10.5v10.5H1zM12.5 1H23v10.5H12.5zM1 12.5h10.5V23H1zM12.5 12.5H23V23H12.5z"/></svg>Microsoft</li><li><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"/></svg>Google</li><li><span class="trust-word">Pax8</span></li></ul><span class="trust-local">Working with businesses Australia-wide</span></div>`;
 return {header,footer,search,cards,trust};
}

export function layoutPages(root){
 const out=[];const walk=d=>{for(const f of fs.readdirSync(path.join(root,d),{withFileTypes:true})){if(['.git','node_modules','scripts','assets'].includes(f.name))continue;const rel=d?d+'/'+f.name:f.name;if(f.isDirectory())walk(rel);else if(f.name.endsWith('.html'))out.push(rel)}};walk('');
 return out.filter(f=>fs.readFileSync(path.join(root,f),'utf8').includes('<header class="site-header brand-header">'));
}
export function applyLayout(file,html){
 const {header,footer,search,cards,trust}=render(file);
 return html.replace(/<!--trust-strip-->[\s\S]*?<!--\/trust-strip-->/g,`<!--trust-strip-->${trust}<!--/trust-strip-->`).replace(/<!--offer-grid-->[\s\S]*?<!--\/offer-grid-->/g,`<!--offer-grid-->${cards}<!--/offer-grid-->`).replace(/<header class="site-header brand-header">[\s\S]*?<\/header>/,header).replace(/<footer class="site-footer[^"]*">[\s\S]*?<\/footer>/,footer).replace(/<dialog id="site-search"[\s\S]*?<\/dialog>/,search);
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const check=process.argv.includes('--check');const stale=[];
 for(const f of layoutPages(root)){const p=path.join(root,f),h=fs.readFileSync(p,'utf8'),n=applyLayout(f,h);if(n!==h){if(check)stale.push(f);else fs.writeFileSync(p,n)}}
 if(check&&stale.length){console.error('Shared header/footer out of date in: '+stale.join(', ')+'\nRun: node scripts/site-layout.mjs');process.exit(1)}
 console.log(check?'Shared layout up to date.':'Shared layout written.');
}
