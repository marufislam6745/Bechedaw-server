import 'dotenv/config';
import { MongoClient } from 'mongodb';
const client = new MongoClient(process.env.MONGODB_URL);
export async function connectToMongoDB() {
    try {
        await client.connect();
        console.log("You successfully connected to MongoDB!");
        return client;
    }
    catch (err) {
        console.dir(err);
    }
}
export const db = client.db('Assignment_10');
// Call this only when your application terminates
export async function disconnectFromMongoDB() {
    await client.close();
}
