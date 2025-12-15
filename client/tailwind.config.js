/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    darkMode: 'class',
    theme: {
        extend: {
            colors: {
                // DB (Deutsche Bahn) brand colors
                'db-blue': '#0065BD',
                'db-dark': '#003865',
            },
        },
    },
    plugins: [],
}
