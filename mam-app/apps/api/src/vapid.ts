import * as webpush from 'web-push';

const k = webpush.generateVAPIDKeys();
console.log('Thêm vào .env của API:\n');
console.log(`VAPID_PUBLIC_KEY=${k.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${k.privateKey}`);
