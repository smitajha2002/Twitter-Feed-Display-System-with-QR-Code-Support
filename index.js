// index.js

import express from "express";
import fetch from "node-fetch";
import sqlite3 from "sqlite3";
import { open } from "sqlite";
import dotenv from "dotenv";
import QRCode from "qrcode";
import path from "path";
import { fileURLToPath } from "url";

// ES Module setup for __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static("public"));

// Declare db variable in a higher scope
let db;

// --- Main function to start the server ---
async function startServer() {
    // Connect to the database and wait for it to be ready
    db = await open({
        filename: "tweets.db",
        driver: sqlite3.Database,
    });

    // Ensure tables exist
    await db.exec(`
        CREATE TABLE IF NOT EXISTS tweets (
            id TEXT PRIMARY KEY,
            text TEXT,
            author TEXT,
            created_at TEXT,
            url TEXT
        );
    `);
    await db.exec(`
        CREATE TABLE IF NOT EXISTS accounts (
            handle TEXT PRIMARY KEY
        );
    `);

    console.log("Database connected successfully.");


    // --- OPTIMIZED BACKEND LOGIC ---
    
    async function fetchTweetsForMultipleAccounts(handles) {
        if (handles.length === 0) return [];
        
        const query = handles.map(handle => `from:${handle}`).join(' OR ');
        const url = `https://api.twitter.com/2/tweets/search/recent?query=(${encodeURIComponent(query)})&tweet.fields=created_at&expansions=author_id&user.fields=username`;

        try {
            const res = await fetch(url, {
                headers: { Authorization: `Bearer ${process.env.TWITTER_BEARER_TOKEN}` },
            });

            if (res.status === 429) {
                console.error('Rate limit exceeded. Waiting for the next refresh cycle.');
                return [];
            }
            if (!res.ok) {
                console.error(`Error fetching tweets: ${res.statusText}`);
                return [];
            }

            const data = await res.json();
            const users = data.includes?.users || [];
            
            if (!data.data) return [];
            
            return data.data.map((tweet) => {
                const authorInfo = users.find(user => user.id === tweet.author_id);
                const authorHandle = authorInfo ? authorInfo.username : 'unknown';
                return {
                    id: tweet.id,
                    text: tweet.text,
                    author: authorHandle,
                    created_at: tweet.created_at,
                    url: `https://x.com/${authorHandle}/status/${tweet.id}`,
                };
            });
        } catch (error) {
            console.error('Failed to fetch from Twitter API:', error);
            return [];
        }
    }

    const refreshDatabase = async () => {
        console.log("Refreshing database with latest tweets...");
        try {
            const accounts = await db.all("SELECT handle FROM accounts");
            const handles = accounts.map(acc => acc.handle);

            if (handles.length > 0) {
                const tweets = await fetchTweetsForMultipleAccounts(handles);
                await db.exec('BEGIN TRANSACTION');
                for (const t of tweets) {
                    await db.run(
                        "INSERT OR IGNORE INTO tweets(id, text, author, created_at, url) VALUES(?,?,?,?,?)",
                        [t.id, t.text, t.author, t.created_at, t.url]
                    );
                }
                await db.exec('COMMIT');
                console.log(`Database refresh complete. Found ${tweets.length} new tweets.`);
            } else {
                console.log("No accounts to track. Skipping refresh.");
            }
        } catch (error) {
            console.error("Error during database refresh:", error);
            // We check if db exists before trying to use it in a catch block
            if (db) await db.exec('ROLLBACK').catch(e => console.error("Rollback failed", e));
        }
    };

    // --- API Routes ---
    
    app.post("/api/accounts", async (req, res) => {
        const { handle } = req.body;
        if (!handle || !/^[A-Za-z0-9_]{1,15}$/.test(handle)) {
            return res.status(400).json({ error: "Invalid Twitter handle" });
        }
        await db.run("INSERT OR IGNORE INTO accounts(handle) VALUES(?)", [handle]);
        refreshDatabase(); 
        res.json({ success: true, handle });
    });

    app.get("/api/accounts", async (req, res) => {
        const accounts = await db.all("SELECT * FROM accounts");
        res.json(accounts);
    });

    app.get("/api/tweets", async (req, res) => {
        const rows = await db.all("SELECT * FROM tweets ORDER BY created_at DESC LIMIT 50");
        res.json(rows);
    });

    app.get("/api/qr", async (req, res) => {
        const { url } = req.query;
        if (!url) return res.status(400).send("URL is required");
        try {
            const qrCodeImage = await QRCode.toBuffer(url, { type: 'png', margin: 1 });
            res.type("png").send(qrCodeImage);
        } catch (err) {
            res.status(500).send("Error generating QR code");
        }
    });

    // --- Server Start and Auto-Refresh ---
    
    // Now that the DB is ready, we can start the server and the refresh cycle
    app.listen(PORT, () =>
      console.log(`🚀 Server running at http://localhost:${PORT}`)
    );

    refreshDatabase();
    setInterval(refreshDatabase, 10 * 60 * 1000);
}

// --- Start the application ---
startServer().catch(err => {
    console.error("Failed to start server:", err);
});