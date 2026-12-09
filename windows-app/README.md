# নেক্সোরা এসএমই — উইন্ডোজ ডেস্কটপ অ্যাপ

Electron র‍্যাপার: অ্যাপের ভেতরেই নেক্সোরা Node সার্ভার চালু হয় (`ELECTRON_RUN_AS_NODE`),
ব্রাউজার-উইন্ডো লোকালহোস্ট থেকে UI দেখায়। ডেটা `NEXORA_DATA_DIR` (AppData) এ সেভ হয়।

## লোকাল ডেভ
```
# রিপো রুট থেকে server.js + public এই ফোল্ডারে server/ এ কপি করুন
mkdir -p server && cp ../server.js server/ && cp -r ../public server/public
npm install
npm start
```

## বিল্ড (Windows EXE)
```
npm run dist     # → dist/ এ nsis ইনস্টলার + portable exe
```
CI: রিপোর Actions ট্যাবে "উইন্ডোজ অ্যাপ বানানো (EXE)" ওয়ার্কফ্লো → Run workflow।
