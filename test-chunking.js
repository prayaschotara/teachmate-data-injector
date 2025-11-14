// Test script for PDF processing and chunking
const fs = require("fs");
const path = require("path");
const { PDFParse } = require("pdf-parse");
const { RecursiveChunker } = require("@chonkiejs/core");
require("dotenv").config();


// ============================================
// CONFIG
// ============================================
const CONFIG = {
    subject: "english",
    grade: 8,
    chapters: [
        { num: 1, title: "WIT AND WISDOM" },
        { num: 2, title: "VALUES AND DISPOSITIONS" },
        { num: 3, title: "MYSTERY AND MAGIC" },
        { num: 4, title: "ENVIRONMENT" },
        { num: 5, title: "SCIENCE AND CURIOSITY" },
    ],
};

// ============================================
// STEP 1: COPY PDFs FROM LOCAL FOLDER
// ============================================
async function copyLocalPDFs() {
    console.log("📥 STEP 1: Copying PDFs from subject/english folder\n");

    const sourcePath = "subject/english";
    const destPath = "data/ncert_pdfs";

    if (!fs.existsSync(destPath)) {
        fs.mkdirSync(destPath, { recursive: true });
    }

    if (!fs.existsSync(sourcePath)) {
        console.log(`✗ Source folder not found: ${sourcePath}`);
        console.log(`  Please create the folder and add your PDF files.\n`);
        return false;
    }

    let copiedCount = 0;
    for (const chapter of CONFIG.chapters) {
        const chNum = chapter.num.toString().padStart(2, "0");
        const sourceFilename = `hepr1${chNum}.pdf`;
        const sourceFilepath = path.join(sourcePath, sourceFilename);

        const destFilename = `english_8_ch${chNum}_${chapter.title.replace(
            / /g,
            "_"
        )}.pdf`;
        const destFilepath = path.join(destPath, destFilename);

        if (fs.existsSync(destFilepath)) {
            console.log(`✓ Already exists: ${destFilename}`);
            copiedCount++;
            continue;
        }

        try {
            if (fs.existsSync(sourceFilepath)) {
                fs.copyFileSync(sourceFilepath, destFilepath);
                console.log(`✓ Copied: ${sourceFilename} → ${destFilename}`);
                copiedCount++;
            } else {
                console.log(`⚠ File not found: ${sourceFilename}`);
            }
        } catch (error) {
            console.log(`✗ Failed to copy Chapter ${chapter.num}: ${error.message}`);
        }
    }

    console.log(`\n✅ Copy complete! (${copiedCount}/${CONFIG.chapters.length} files)\n`);
    return copiedCount > 0;
}

// ============================================
// STEP 2: EXTRACT TEXT FROM PDFs
// ============================================
async function extractTextFromPDFs() {
    console.log("📄 STEP 2: Extracting Text from PDFs\n");

    if (!fs.existsSync("data/extracted_text")) {
        fs.mkdirSync("data/extracted_text", { recursive: true });
    }

    const pdfFiles = fs
        .readdirSync("data/ncert_pdfs")
        .filter((f) => f.endsWith(".pdf"));

    if (pdfFiles.length === 0) {
        console.log("✗ No PDF files found to extract\n");
        return false;
    }

    let extractedCount = 0;
    for (const file of pdfFiles) {
        console.log(`Processing: ${file}`);

        try {
            const filePath = path.join("data/ncert_pdfs", file);
            const parser = new PDFParse({ url: filePath });
            const result = await parser.getText();

            const textFile = file.replace(".pdf", ".txt");
            fs.writeFileSync(`data/extracted_text/${textFile}`, result.text);

            const wordCount = result.text.split(/\s+/).length;
            const pageCount = result.pages ? result.pages.length : "unknown";
            console.log(`✓ Extracted: ${textFile} (${wordCount} words, ${pageCount} pages)\n`);
            extractedCount++;
        } catch (error) {
            console.log(`✗ Error extracting ${file}: ${error.message}\n`);
        }
    }

    console.log(`✅ Text extraction complete! (${extractedCount}/${pdfFiles.length} files)\n`);
    return extractedCount > 0;
}

// ============================================
// STEP 3: CHUNK TEXT WITH CHONKIE
// ============================================
async function chunkAllTexts() {
    console.log("✂️ STEP 3: Chunking Text with Chonkie.js\n");

    if (!fs.existsSync("data/chunks")) {
        fs.mkdirSync("data/chunks", { recursive: true });
    }

    const textFiles = fs
        .readdirSync("data/extracted_text")
        .filter((f) => f.endsWith(".txt"));

    if (textFiles.length === 0) {
        console.log("✗ No text files found to chunk\n");
        return false;
    }

    // Initialize Chonkie recursive chunker
    const chunker = await RecursiveChunker.create({
        chunkSize: 1000,
        minCharactersPerChunk: 200
    });

    let totalChunks = 0;
    const chunkStats = [];

    for (const file of textFiles) {
        const chapterMatch = file.match(/ch(\d+)/);
        const chapterNum = chapterMatch ? parseInt(chapterMatch[1]) : 0;

        const topic =
            CONFIG.chapters.find((ch) => ch.num === chapterNum)?.title || "Unknown";

        console.log(`Chunking: ${file} (Chapter ${chapterNum}: ${topic})`);

        const text = fs.readFileSync(`data/extracted_text/${file}`, "utf-8");

        // Use Chonkie to chunk the text
        const chonkieChunks = await chunker.chunk(text);
        // Transform Chonkie chunks to our format
        const chunks = [];
        for (const chunk of chonkieChunks) {
            // Classify content type based on content
            let contentType = "explanation";
            if (chunk.text.match(/Exercise|Problem|Question/i)) {
                contentType = "exercise";
            } else if (chunk.text.match(/Example|Solution|Solved/i)) {
                contentType = "example";
            } else if (chunk.text.match(/Definition|Key Point|Note/i)) {
                contentType = "definition";
            }

            chunks.push({
                id: `${CONFIG.subject}_${CONFIG.grade}_ch${chapterNum}_chunk${chunks.length}`,
                chapter: chapterNum,
                chunkIndex: chunks.length,
                content: chunk.text,
                contentType: contentType,
                subject: CONFIG.subject,
                grade: CONFIG.grade,
                topic: topic,
                tokenCount: chunk.text.split(/\s+/).length,
            });
        }

        const chunkFile = file.replace(".txt", "_chunks.json");
        fs.writeFileSync(
            `data/chunks/${chunkFile}`,
            JSON.stringify(chunks, null, 2)
        );

        // Analyze chunk types
        const typeCount = chunks.reduce((acc, chunk) => {
            acc[chunk.contentType] = (acc[chunk.contentType] || 0) + 1;
            return acc;
        }, {});

        const avgTokens = chunks.reduce((sum, c) => sum + c.tokenCount, 0) / chunks.length;

        console.log(`✓ Created ${chunks.length} chunks`);
        console.log(`  Avg tokens per chunk: ${Math.round(avgTokens)}`);
        console.log(`  Types: ${JSON.stringify(typeCount)}\n`);

        chunkStats.push({
            chapter: chapterNum,
            topic: topic,
            chunkCount: chunks.length,
            avgTokens: Math.round(avgTokens),
            types: typeCount,
        });

        totalChunks += chunks.length;
    }

    console.log(`✅ Total chunks created: ${totalChunks}\n`);
    return { totalChunks, chunkStats };
}

// ============================================
// VALIDATION & PREVIEW
// ============================================
function validateAndPreview() {
    console.log("🔍 STEP 4: Validating Chunks\n");

    const chunkFiles = fs
        .readdirSync("data/chunks")
        .filter((f) => f.endsWith(".json"));

    if (chunkFiles.length === 0) {
        console.log("✗ No chunk files found\n");
        return;
    }

    console.log(`Found ${chunkFiles.length} chunk files\n`);

    // Preview first chunk from first file
    const firstFile = chunkFiles[0];
    const chunks = JSON.parse(fs.readFileSync(`data/chunks/${firstFile}`, "utf-8"));

    if (chunks.length > 0) {
        console.log("📋 Sample Chunk Preview:\n");
        console.log("─".repeat(60));
        const sample = chunks[0];
        console.log(`ID: ${sample.id}`);
        console.log(`Chapter: ${sample.chapter}`);
        console.log(`Topic: ${sample.topic}`);
        console.log(`Chunk Index: ${sample.chunkIndex}`);
        console.log(`Type: ${sample.contentType}`);
        console.log(`Token Count: ${sample.tokenCount}`);
        console.log(`Content Length: ${sample.content.length} chars`);
        console.log(`\nContent Preview (first 200 chars):`);
        console.log(sample.content.substring(0, 200) + "...");
        console.log("─".repeat(60));
    }

    console.log("\n✅ Validation complete!\n");
}

// ============================================
// MAIN TEST EXECUTION
// ============================================
async function main() {
    console.log("\n");
    console.log("╔════════════════════════════════════════════════════════════════╗");
    console.log("║         TEST: PDF → TEXT → CHUNKS PIPELINE                    ║");
    console.log("╚════════════════════════════════════════════════════════════════╝\n");

    try {
        // Step 1: Copy PDFs
        const hasPDFs = await copyLocalPDFs();
        if (!hasPDFs) {
            console.log("❌ No PDFs found. Please add PDF files to subject/english folder.");
            process.exit(1);
        }

        // Step 2: Extract Text
        const hasText = await extractTextFromPDFs();
        if (!hasText) {
            console.log("❌ Text extraction failed.");
            process.exit(1);
        }

        // Step 3: Chunk Text
        const result = await chunkAllTexts();
        if (!result) {
            console.log("❌ Chunking failed.");
            process.exit(1);
        }

        // Step 4: Validate
        validateAndPreview();

        console.log("╔════════════════════════════════════════════════════════════════╗");
        console.log("║  ✅ TEST COMPLETE - Chunks generated successfully!           ║");
        console.log("╚════════════════════════════════════════════════════════════════╝\n");

        console.log("📊 Summary:");
        console.log(`   Total chunks: ${result.totalChunks}`);
        console.log(`   Files processed: ${result.chunkStats.length}`);
        console.log("\n📁 Output locations:");
        console.log("   PDFs: data/ncert_pdfs/");
        console.log("   Text: data/extracted_text/");
        console.log("   Chunks: data/chunks/");
        console.log("\n💡 Next steps:");
        console.log("   1. Review the chunks in data/chunks/");
        console.log("   2. If satisfied, run the full pipeline with embeddings");
        console.log();
    } catch (error) {
        console.error("❌ Test failed:", error);
        process.exit(1);
    }
}

// Run test
main().catch(console.error);
