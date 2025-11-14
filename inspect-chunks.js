// Inspect generated chunks
const fs = require("fs");

function inspectChunks() {
    console.log("\n🔍 CHUNK INSPECTOR\n");
    console.log("═".repeat(70));

    if (!fs.existsSync("data/chunks")) {
        console.log("❌ No chunks folder found. Run test-chunking.js first.\n");
        return;
    }

    const chunkFiles = fs
        .readdirSync("data/chunks")
        .filter((f) => f.endsWith(".json"));

    if (chunkFiles.length === 0) {
        console.log("❌ No chunk files found.\n");
        return;
    }

    console.log(`Found ${chunkFiles.length} chunk file(s)\n`);

    let totalChunks = 0;
    let allTypes = {};

    chunkFiles.forEach((file, idx) => {
        console.log(`\n📄 File ${idx + 1}: ${file}`);
        console.log("─".repeat(70));

        const chunks = JSON.parse(fs.readFileSync(`data/chunks/${file}`, "utf-8"));
        totalChunks += chunks.length;

        // Count types
        const types = chunks.reduce((acc, chunk) => {
            acc[chunk.contentType] = (acc[chunk.contentType] || 0) + 1;
            allTypes[chunk.contentType] = (allTypes[chunk.contentType] || 0) + 1;
            return acc;
        }, {});

        console.log(`   Total chunks: ${chunks.length}`);
        console.log(`   Content types: ${JSON.stringify(types, null, 2)}`);

        // Show first 3 chunks
        console.log(`\n   First 3 chunks:`);
        chunks.slice(0, 3).forEach((chunk, i) => {
            console.log(`\n   ${i + 1}. ID: ${chunk.id}`);
            console.log(`      Section: ${chunk.section} | Type: ${chunk.contentType}`);
            console.log(`      Content: ${chunk.content.substring(0, 100).replace(/\n/g, " ")}...`);
        });
    });

    console.log("\n" + "═".repeat(70));
    console.log("📊 OVERALL STATISTICS");
    console.log("═".repeat(70));
    console.log(`Total chunks across all files: ${totalChunks}`);
    console.log(`Content type distribution:`);
    Object.entries(allTypes).forEach(([type, count]) => {
        const percentage = ((count / totalChunks) * 100).toFixed(1);
        console.log(`   ${type}: ${count} (${percentage}%)`);
    });
    console.log();
}

inspectChunks();
