import { mkdir, open, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(scriptDirectory, '../.env'), quiet: true });

const databaseName = 'FastFood';
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const outputDirectory = resolve(scriptDirectory, '../../../exports', `${databaseName}-${timestamp}`);
const pendingDirectory = `${outputDirectory}.partial`;
const { MongoClient, BSON } = mongoose.mongo;
let client;

try {
    if (!process.env.MONGODB_URI) throw new Error('Missing MONGODB_URI');
    client = new MongoClient(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 15000,
        connectTimeoutMS: 15000,
    });
    await client.connect();
    const database = client.db(databaseName);
    const collections = (await database.listCollections({}, { nameOnly: true }).toArray())
        .map(collection => collection.name).sort();
    await mkdir(pendingDirectory, { recursive: true });

    const manifest = {
        database: databaseName,
        startedAt: new Date().toISOString(),
        format: 'MongoDB Extended JSON v2 (canonical)',
        combinedFile: `${databaseName}.json`,
        collections: [],
    };
    const combined = await open(join(pendingDirectory, manifest.combinedFile), 'wx');
    try {
        await combined.writeFile('{\n');
        for (const [index, name] of collections.entries()) {
            const filename = `collection-${encodeURIComponent(name).replace(/\*/g, '%2A')}.json`;
            const file = await open(join(pendingDirectory, filename), 'wx');
            const cursor = database.collection(name).find({});
            let count = 0;
            try {
                await file.writeFile('[\n');
                await combined.writeFile(`${index ? ',\n' : ''}${JSON.stringify(name)}: [\n`);
                for await (const document of cursor) {
                    const serialized = BSON.EJSON.stringify(document, null, 2, { relaxed: false });
                    const entry = `${count ? ',\n' : ''}${serialized}`;
                    await file.writeFile(entry);
                    await combined.writeFile(entry);
                    count++;
                }
                await file.writeFile('\n]\n');
                await combined.writeFile('\n]');
            } finally {
                await cursor.close();
                await file.close();
            }
            const documents = BSON.EJSON.parse(await readFile(join(pendingDirectory, filename), 'utf8'));
            if (!Array.isArray(documents) || documents.length !== count) {
                throw new Error(`Verification failed: ${name}`);
            }
            manifest.collections.push({ name, file: filename, documents: count });
            console.log(`${name}: ${count} documents`);
        }
        await combined.writeFile('\n}\n');
    } finally {
        await combined.close();
    }

    const exported = JSON.parse(await readFile(join(pendingDirectory, manifest.combinedFile), 'utf8'));
    if (Object.keys(exported).length !== manifest.collections.length || manifest.collections.some(
        collection => !Array.isArray(exported[collection.name]) || exported[collection.name].length !== collection.documents,
    )) throw new Error('Combined export verification failed');

    manifest.finishedAt = new Date().toISOString();
    manifest.totalDocuments = manifest.collections.reduce((sum, collection) => sum + collection.documents, 0);
    await writeFile(join(pendingDirectory, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
    await rename(pendingDirectory, outputDirectory);
    console.log(`Export verified: ${manifest.collections.length} collections, ${manifest.totalDocuments} documents`);
    console.log(`Output directory: ${outputDirectory}`);
} catch (error) {
    // Avoid printing connection credentials or exported documents in diagnostics.
    console.error(`Database export failed: ${error.name}${error.code ? ` (${error.code})` : ''}`);
    process.exitCode = 1;
} finally {
    await client?.close();
}
