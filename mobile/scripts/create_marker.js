const fs = require('fs');

// Create a 20x20 PNG with a blue dot and white border
// This is a minimal valid PNG file with the dot graphic
const pngData = Buffer.from([
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, // PNG signature
    0x00, 0x00, 0x00, 0x0D, // IHDR length
    0x49, 0x48, 0x44, 0x52, // IHDR chunk type
    0x00, 0x00, 0x00, 0x14, // width: 20
    0x00, 0x00, 0x00, 0x14, // height: 20
    0x08, 0x06, // bit depth 8, color type 6 (RGBA)
    0x00, 0x00, 0x00, // compression, filter, interlace
    0x2B, 0xE0, 0x15, 0x37, // CRC
]);

// Better approach - write raw RGBA and use a library
// Actually let's write a Node script that uses canvas

const { createCanvas } = require('canvas');
const canvas = createCanvas(20, 20);
const ctx = canvas.getContext('2d');

// Clear background (transparent)
ctx.clearRect(0, 0, 20, 20);

// Draw white border circle
ctx.beginPath();
ctx.arc(10, 10, 8, 0, Math.PI * 2);
ctx.fillStyle = 'white';
ctx.fill();

// Draw blue inner circle
ctx.beginPath();
ctx.arc(10, 10, 5, 0, Math.PI * 2);
ctx.fillStyle = '#0065BD';
ctx.fill();

// Save
const buffer = canvas.toBuffer('image/png');
fs.writeFileSync('assets/station_dot.png', buffer);
console.log('Created station_dot.png');
