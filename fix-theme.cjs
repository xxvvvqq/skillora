const fs = require('fs');
const path = require('path');

function processDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      processDir(fullPath);
    } else if (fullPath.endsWith('.tsx') || fullPath.endsWith('.ts')) {
      let content = fs.readFileSync(fullPath, 'utf8');
      
      content = content.replace(/(?<!dark:)bg-\[#111827\]/g, 'bg-white dark:bg-[#111827]');
      content = content.replace(/(?<!dark:)bg-\[#1f2937\]/g, 'bg-gray-50 dark:bg-[#1f2937]');
      content = content.replace(/(?<!dark:)bg-\[#172237\]/g, 'bg-gray-100 dark:bg-[#172237]');
      content = content.replace(/(?<!dark:)bg-\[#0d131f\]/g, 'bg-gray-50 dark:bg-[#0d131f]');
      content = content.replace(/(?<!dark:)bg-\[#070a12\]/g, 'bg-gray-100 dark:bg-[#070a12]');
      content = content.replace(/(?<!dark:)bg-slate-900\/60/g, 'bg-white dark:bg-slate-900/60');
      content = content.replace(/(?<!dark:)bg-slate-900\/50/g, 'bg-gray-50 dark:bg-slate-900/50');
      
      content = content.replace(/(?<!dark:)border-gray-800/g, 'border-gray-200 dark:border-gray-800');
      content = content.replace(/(?<!dark:)border-gray-700/g, 'border-gray-300 dark:border-gray-700');
      content = content.replace(/(?<!dark:)border-slate-800/g, 'border-slate-200 dark:border-slate-800');

      fs.writeFileSync(fullPath, content);
    }
  }
}

processDir(path.join(__dirname, 'src'));
console.log('Fixed themes');
