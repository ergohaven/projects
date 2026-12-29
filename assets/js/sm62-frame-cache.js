/* Bounded decoded bitmap LRU; no native PNGs are loaded by the viewer. */
(function(root){
'use strict';
class FrameCache {
 constructor({load,onReady=()=>{},onError=()=>{},limit=8,concurrency=2,count=49}) {Object.assign(this,{load,onReady,onError,limit,concurrency,count});this.cache=new Map();this.inflight=new Set();this.failed=new Set();this.queue=[];this.target=0;this.display=-1;this.direction=1;this.closed=false;this.peak=0;this.pinned=null;}
 get(i){const x=this.cache.get(i);if(x){this.cache.delete(i);this.cache.set(i,x);}return x;}
 nearest(i){return [...this.cache.keys()].sort((a,b)=>Math.abs(a-i)-Math.abs(b-i))[0];}
 setTarget(i,radius=3){i=this.pinned??Math.max(0,Math.min(this.count-1,i));this.direction=Math.sign(i-this.target)||this.direction;this.target=i;this.failed.delete(i);const order=[i];if(this.pinned===null)for(let d=1;d<=radius;d++)order.push(i+d*this.direction,i-d*this.direction);this.queue=[...new Set(order)].filter(n=>n>=0&&n<this.count&&!this.cache.has(n)&&!this.inflight.has(n)&&!this.failed.has(n));this.pump();}
 // Only latched scenes use this: retain the original final raster for resize
 // redraws, cancel queued neighbors and close irrelevant late decode results.
 retainOnly(i){if(this.closed)return;i=Math.max(0,Math.min(this.count-1,i));this.pinned=i;this.limit=1;this.target=i;this.display=i;for(const [n,b]of this.cache)if(n!==i){b.close();this.cache.delete(n)}this.queue=[];this.setTarget(i);}
 markDisplayed(i){this.display=i;this.get(i);}
 trim(){while(this.cache.size>this.limit){const victim=[...this.cache.keys()].find(i=>i!==this.display&&i!==this.target);if(victim===undefined)break;this.cache.get(victim).close();this.cache.delete(victim);}}
 pump(){if(this.closed)return;while(this.inflight.size<this.concurrency&&this.queue.length){const i=this.queue.shift();if(this.cache.has(i)||this.inflight.has(i))continue;this.inflight.add(i);Promise.resolve().then(()=>this.load(i)).then(bitmap=>{if(this.closed||(this.pinned!==null&&i!==this.pinned)){bitmap.close();return;}this.cache.set(i,bitmap);this.trim();this.peak=Math.max(this.peak,this.cache.size);this.onReady(i);}).catch(e=>{if(!this.closed){this.failed.add(i);this.onError(i,e);}}).finally(()=>{this.inflight.delete(i);this.pump();});}}
 dispose(){this.closed=true;this.queue=[];for(const x of this.cache.values())x.close();this.cache.clear();}
}
if(typeof module!=='undefined')module.exports=FrameCache;else root.Sm62FrameCache=FrameCache;
})(globalThis);
