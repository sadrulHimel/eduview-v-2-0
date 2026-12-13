/* Run before every deploy (firebase.json "predeploy"). Writes public/sw.js with a version that changes whenever any file changes. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = process.argv[2] || path.join(__dirname, 'public');
const SKIP = /^(sw\.js|\.DS_Store)$|^nascd|\salias$|^Images\/(Edu_view_favicon|EduView-Logo)\.png$/;
function walk(d, base){
  return fs.readdirSync(d, {withFileTypes: true}).flatMap(function(e){
    const rel = base ? base + '/' + e.name : e.name;
    if (e.name.startsWith('.')) return [];
    return e.isDirectory() ? walk(path.join(d, e.name), rel) : [rel];
  });
}
const files = walk(root, '').filter(function(f){ return !SKIP.test(f) && /\.(html|js|css|json|webp|png|svg|ico)$/.test(f); }).sort();
const h = crypto.createHash('sha1');
files.forEach(function(f){ h.update(f); h.update(fs.readFileSync(path.join(root, f))); });
const version = h.digest('hex').slice(0, 10);
const tpl = fs.readFileSync(path.join(__dirname, 'sw-template.js'), 'utf8');
const out = tpl.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files.map(function(f){ return '/' + f; }), null, 1));
fs.writeFileSync(path.join(root, 'sw.js'), out);
const kb = Math.round(files.reduce(function(s, f){ return s + fs.statSync(path.join(root, f)).size; }, 0) / 1024);
console.log('sw.js written: version ' + version + ', ' + files.length + ' files, ' + kb + ' KB precached');
