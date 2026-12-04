import { timedCardCaptions } from './timed-game.js';
import { formatPromptDate } from './prompts.js';

export function timedEntryHeader(entry,{showAuthor=true,promptHeading=false,headingLevel=2}={}) {
  const header=document.createElement('div');header.className='timed-entry-heading';
  const meta=document.createElement('p');meta.className='timed-entry-meta';
  const date=document.createElement('time');date.dateTime=entry.date;date.textContent=formatPromptDate(entry.date).toLowerCase();
  meta.append(date);if(showAuthor)meta.append(document.createTextNode(` * by ${entry.displayName || 'anonymous'}`));
  const parts=timedCardCaptions(entry.prompts).map(part=>part.replace(/\.\.\.$/,''));
  const summary=parts.join(' ... ');
  const prompt=document.createElement(promptHeading?`h${headingLevel}`:'p');prompt.className='timed-entry-prompt';prompt.textContent=`"${summary.charAt(0).toUpperCase()+summary.slice(1)}"`;
  header.append(meta,prompt);return header;
}

export function timedFigure(src,prompt,index,label=prompt) {
  const figure=document.createElement('figure');figure.className='timed-figure';
  const image=new Image();image.src=src;image.alt=`round ${index+1}: ${prompt}`;
  image.width=1200;image.height=1200;image.loading='lazy';
  figure.append(image);
  if(label!==null) {const caption=document.createElement('figcaption');caption.textContent=label;figure.append(caption);}
  return figure;
}
export function timedSequence(images,prompts,{abbreviated=false,showCaptions=true}={}) {
  const sequence=document.createElement('div');sequence.className='timed-sequence';
  const labels=abbreviated?timedCardCaptions(prompts):prompts;
  images.forEach((image,index)=>sequence.append(timedFigure(image,prompts[index],index,showCaptions?labels[index]:null)));
  return sequence;
}
