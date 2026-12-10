import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {mergeCatalog,categories} from '../lib/vod-merge.js';
const raw=fs.readFileSync('public/catalog-index.json');
const snap=fs.readFileSync('public/vod-category-snapshot.json');
const result=mergeCatalog(JSON.parse(raw),[],JSON.parse(snap).categories||[]);
const covers=Object.fromEntries(categories.map(c=>[c,result.items.filter(x=>x.categories.includes(c)&&x.poster_path?.startsWith('/')).slice(0,4).map(x=>x.poster_path)]));
const summary={version:createHash('sha256').update(raw).update(snap).digest('hex'),counts:result.counts,added:result.added,covers};
fs.writeFileSync('public/category-summary-base.json',JSON.stringify(summary));
