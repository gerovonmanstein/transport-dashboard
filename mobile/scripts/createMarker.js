const fs = require('fs');
const { createCanvas } = require('canvas');

const canvas = createCanvas(10, 10);
const ctx = canvas.getContext('2d');

// Clear canvas (transparent)
ctx.clearRect(0, 0, 10, 10);

// Draw white border circle
ctx.beginPath();
ctx.arc(5, 5, 4, 0, 2 * Math.PI);
ctx.fillStyle = '#FFFFFF';
ctx.fill();

// Draw red circle
ctx.beginPath();
ctx.arc(5, 5, 3, 0, 2 * Math.PI);
ctx.fillStyle = '#EC0016';
ctx.fill();

// Save as PNG
const buffer = canvas.toBuffer('image/png');
fs.writeFileSync('../assets/marker.png', buffer);
console.log('Marker created!');
