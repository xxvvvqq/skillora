import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const directoryPath = path.join(process.cwd(), 'public', 'assets');

fs.readdir(directoryPath, async (err, files) => {
  if (err) {
    console.error('Unable to scan directory: ' + err);
    return;
  }
  for (const file of files) {
    if (file.endsWith('.png')) {
      const inputPath = path.join(directoryPath, file);
      const outputPath = path.join(directoryPath, file.replace('.png', '.webp'));

      try {
        await sharp(inputPath)
          .webp({ quality: 80 })
          .toFile(outputPath);
        console.log(`Converted ${file} to .webp`);
        fs.unlinkSync(inputPath); // Remove original png
      } catch (error) {
        console.error(`Error converting ${file}:`, error);
      }
    }
  }
  console.log('Conversion complete!');
});
