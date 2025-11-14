// Test script for embedding generation
const fs = require("fs");
const axios = require("axios");
require("dotenv").config();

// ============================================
// CONFIG
// ============================================
const CONFIG = {
    subject: "english",
    grade: 8,
    openRouterKey: process.env.OPENROUTER_API_KEY,
};

// ============================================
// EMBEDDING GENERATION
// ============================================
async function generateEmbeddings(text) {
    try {
        const response = await axios.post(
            "https://openrouter.ai/api/v1/embeddings",
            {
                input: text.substring(0, 8000), // OpenAI limit
                model: "openai/text-embedding-ada-002",
            },
            {
                headers: {
                    Authorization: `Bearer ${CONFIG.openRouterKey}`,
                    "Content-Type": "application/json",
                    "HTTP-Referer": "http://localhost:3000",
                    "X-Title": "TeachMate Embeddings",
                },
            }
        );

        return response.data.data[0].embedding;
    } catch (error) {
        console.error("Error generating embedding:", error.response?.data || error.message);
        return null;
    }
}

// ============================================
// TEST EMBEDDING GENERATION
// ============================================
async function testEmbeddingGeneration() {
    console.log("\n🧪 Testing Embedding Generation\n");
    console.log("─".repeat(60));

    // Test 1: Simple text
    console.log("\n1️⃣ Test: Simple text embedding");
    const simpleText = "This is a test sentence for embedding generation.";
    const simpleEmbedding = await generateEmbeddings(simpleText);

    if (simpleEmbedding) {
        console.log(`✓ Embedding generated successfully`);
        console.log(`  Dimension: ${simpleEmbedding.length}`);
        console.log(`  First 5 values: [${simpleEmbedding.slice(0, 5).map(v => v.toFixed(4)).join(", ")}...]`);
        console.log(`  Data type: ${typeof simpleEmbedding[0]}`);
    } else {
        console.log(`✗ Failed to generate embedding`);
        return false;
    }

    // Test 2: Longer text
    console.log("\n2️⃣ Test: Longer text embedding");
    const longText = `
        Chapter 1: Wit and Wisdom
        This chapter explores various aspects of wit and wisdom through different stories and examples.
        Students will learn about clever thinking and wise decision-making.
    `.repeat(5);
    const longEmbedding = await generateEmbeddings(longText);

    if (longEmbedding) {
        console.log(`✓ Embedding generated successfully`);
        console.log(`  Dimension: ${longEmbedding.length}`);
    } else {
        console.log(`✗ Failed to generate embedding`);
        return false;
    }

    // Test 3: Empty/invalid text
    console.log("\n3️⃣ Test: Empty text handling");
    const emptyEmbedding = await generateEmbeddings("");
    if (emptyEmbedding) {
        console.log(`✓ Empty text handled (embedding generated)`);
    } else {
        console.log(`⚠ Empty text returned null (expected behavior)`);
    }

    console.log("\n─".repeat(60));
    return true;
}

// ============================================
// TEST CHUNK EMBEDDINGS
// ============================================
async function testChunkEmbeddings() {
    console.log("\n🧠 Testing Chunk Embeddings\n");
    console.log("─".repeat(60));

    // Check if chunks exist
    if (!fs.existsSync("data/chunks")) {
        console.log("✗ No chunks folder found. Run test-chunking.js first.");
        return false;
    }

    const chunkFiles = fs
        .readdirSync("data/chunks")
        .filter((f) => f.endsWith(".json"));

    if (chunkFiles.length === 0) {
        console.log("✗ No chunk files found. Run test-chunking.js first.");
        return false;
    }

    console.log(`\nFound ${chunkFiles.length} chunk files`);

    // Test first file, first 3 chunks
    const firstFile = chunkFiles[0];
    console.log(`\nTesting embeddings for: ${firstFile}\n`);

    const chunks = JSON.parse(fs.readFileSync(`data/chunks/${firstFile}`, "utf-8"));
    const testChunks = chunks.slice(0, 3); // Test first 3 chunks

    const embeddedChunks = [];

    for (let i = 0; i < testChunks.length; i++) {
        const chunk = testChunks[i];
        console.log(`\nChunk ${i + 1}/${testChunks.length}:`);
        console.log(`  ID: ${chunk.id}`);
        console.log(`  Type: ${chunk.contentType}`);
        console.log(`  Tokens: ${chunk.tokenCount}`);

        // Combine fields for embedding (same as main pipeline)
        const textToEmbed = `${chunk.topic} ${chunk.content.substring(0, 1000)}`;
        console.log(`  Text to embed length: ${textToEmbed.length} chars`);

        const embedding = await generateEmbeddings(textToEmbed);

        if (embedding) {
            console.log(`  ✓ Embedding generated (dimension: ${embedding.length})`);
            embeddedChunks.push({
                ...chunk,
                embedding: embedding,
            });
        } else {
            console.log(`  ✗ Failed to generate embedding`);
        }

        // Rate limiting
        await new Promise((r) => setTimeout(r, 500));
    }

    console.log("\n─".repeat(60));
    console.log(`\n✅ Successfully embedded ${embeddedChunks.length}/${testChunks.length} chunks`);

    // Save test results
    if (!fs.existsSync("data/test_vectors")) {
        fs.mkdirSync("data/test_vectors", { recursive: true });
    }

    const testOutputFile = `data/test_vectors/test_embeddings_${Date.now()}.json`;
    fs.writeFileSync(testOutputFile, JSON.stringify(embeddedChunks, null, 2));
    console.log(`\n💾 Test embeddings saved to: ${testOutputFile}`);

    return embeddedChunks.length > 0;
}

// ============================================
// VALIDATE EMBEDDING STRUCTURE
// ============================================
function validateEmbeddingStructure() {
    console.log("\n🔍 Validating Embedding Structure\n");
    console.log("─".repeat(60));

    const testFiles = fs
        .readdirSync("data/test_vectors")
        .filter((f) => f.endsWith(".json"));

    if (testFiles.length === 0) {
        console.log("✗ No test embedding files found");
        return false;
    }

    const latestFile = testFiles.sort().reverse()[0];
    console.log(`\nValidating: ${latestFile}\n`);

    const embeddedChunks = JSON.parse(
        fs.readFileSync(`data/test_vectors/${latestFile}`, "utf-8")
    );

    let allValid = true;

    for (const chunk of embeddedChunks) {
        console.log(`Chunk: ${chunk.id}`);

        // Check required fields
        const requiredFields = ["id", "chapter", "content", "contentType", "subject", "grade", "topic", "embedding"];
        const missingFields = requiredFields.filter(field => !chunk[field]);

        if (missingFields.length > 0) {
            console.log(`  ✗ Missing fields: ${missingFields.join(", ")}`);
            allValid = false;
        } else {
            console.log(`  ✓ All required fields present`);
        }

        // Check embedding
        if (Array.isArray(chunk.embedding)) {
            console.log(`  ✓ Embedding is array (length: ${chunk.embedding.length})`);

            if (chunk.embedding.length === 1536) {
                console.log(`  ✓ Correct dimension (1536 for ada-002)`);
            } else {
                console.log(`  ✗ Wrong dimension (expected 1536, got ${chunk.embedding.length})`);
                allValid = false;
            }

            // Check if all values are numbers
            const allNumbers = chunk.embedding.every(v => typeof v === "number");
            if (allNumbers) {
                console.log(`  ✓ All embedding values are numbers`);
            } else {
                console.log(`  ✗ Some embedding values are not numbers`);
                allValid = false;
            }
        } else {
            console.log(`  ✗ Embedding is not an array`);
            allValid = false;
        }

        console.log();
    }

    console.log("─".repeat(60));
    return allValid;
}

// ============================================
// MAIN TEST EXECUTION
// ============================================
async function main() {
    console.log("\n");
    console.log("╔════════════════════════════════════════════════════════════════╗");
    console.log("║              TEST: EMBEDDING GENERATION                        ║");
    console.log("╚════════════════════════════════════════════════════════════════╝");

    // Check API key
    if (!CONFIG.openRouterKey) {
        console.log("\n❌ Error: OPENROUTER_API_KEY not found in .env file");
        console.log("   Please add your OpenRouter API key to .env file:");
        console.log("   OPENROUTER_API_KEY=your_key_here\n");
        process.exit(1);
    }

    console.log(`\n✓ OpenRouter API Key found (${CONFIG.openRouterKey.substring(0, 10)}...)\n`);

    try {
        // Test 1: Basic embedding generation
        const basicTest = await testEmbeddingGeneration();
        if (!basicTest) {
            console.log("\n❌ Basic embedding test failed");
            process.exit(1);
        }

        // Test 2: Chunk embeddings
        const chunkTest = await testChunkEmbeddings();
        if (!chunkTest) {
            console.log("\n❌ Chunk embedding test failed");
            process.exit(1);
        }

        // Test 3: Validate structure
        const validationTest = validateEmbeddingStructure();
        if (!validationTest) {
            console.log("\n❌ Embedding validation failed");
            process.exit(1);
        }

        console.log("\n╔════════════════════════════════════════════════════════════════╗");
        console.log("║  ✅ ALL TESTS PASSED - Embeddings working correctly!         ║");
        console.log("╚════════════════════════════════════════════════════════════════╝\n");

        console.log("📊 Summary:");
        console.log("   ✓ Basic embedding generation works");
        console.log("   ✓ Chunk embeddings generated successfully");
        console.log("   ✓ Embedding structure is valid");
        console.log("\n💡 Next steps:");
        console.log("   1. Review test embeddings in data/test_vectors/");
        console.log("   2. Run full pipeline to embed all chunks");
        console.log("   3. Upload to Pinecone for testing\n");
    } catch (error) {
        console.error("\n❌ Test failed:", error);
        process.exit(1);
    }
}

// Run test
main().catch(console.error);
