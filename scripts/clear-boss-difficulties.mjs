// Usage: node scripts/clear-boss-difficulties.mjs backup <absolute-backup.json>
//        node scripts/clear-boss-difficulties.mjs clear <absolute-backup.json>
//        node scripts/clear-boss-difficulties.mjs restore <absolute-backup.json>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const [action, filename] = process.argv.slice(2);
if (!['backup', 'clear', 'restore'].includes(action) || !filename) {
    throw new Error('Expected backup|clear|restore and backup filename');
}
const backupPath = resolve(filename);
if (!process.env.FIREBASE_PROJECT_ID || !process.env.FIREBASE_CLIENT_EMAIL || !process.env.FIREBASE_PRIVATE_KEY) {
    throw new Error('Firebase Admin credentials are required in environment variables');
}
initializeApp({ credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
}) });
const collection = getFirestore().collection('boss');

if (action === 'backup') {
    if (existsSync(backupPath)) throw new Error('Backup file already exists');
    const snapshot = await collection.get();
    const records = snapshot.docs.map((doc) => ({
        id: doc.id,
        updateTime: doc.updateTime.toDate().toISOString(),
        difficulty: doc.data().difficulty ?? []
    }));
    writeFileSync(backupPath, JSON.stringify({ createdAt: new Date().toISOString(), records }, null, 2), { flag: 'wx', mode: 0o600 });
    console.log(`Backed up ${records.length} content records to ${backupPath}`);
} else {
    const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
    if (!Array.isArray(backup.records)) throw new Error('Invalid backup file');
    let updated = 0;
    for (const record of backup.records) {
        const ref = collection.doc(record.id);
        const snapshot = await ref.get();
        if (!snapshot.exists) throw new Error(`Content ${record.id} is missing; stopped after ${updated} updates`);
        if (action === 'clear') {
            if (JSON.stringify(snapshot.data().difficulty ?? []) === '[]') continue;
            if (snapshot.updateTime.toDate().toISOString() !== record.updateTime) {
                throw new Error(`Content ${record.id} changed after backup; stopped after ${updated} updates`);
            }
            await ref.update({ difficulty: [] }, { lastUpdateTime: snapshot.updateTime });
        } else {
            // Restore only records whose arrays are still empty; avoid replacing new administrator edits.
            if (JSON.stringify(snapshot.data().difficulty ?? []) !== '[]') continue;
            await ref.update({ difficulty: record.difficulty }, { lastUpdateTime: snapshot.updateTime });
        }
        updated++;
    }
    console.log(`${action}: updated ${updated} content records. Restart the app or wait for the 300-second boss cache to expire.`);
}
