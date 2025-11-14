// scripts/parseClass8Math.js
const fs = require("fs");
const path = require("path");
const axios = require("axios");
const pdfParse = require("pdf-parse");
const { PineconeClient } = require("@pinecone-database/pinecone");
require("dotenv").config();

// ============================================
// CONFIG
// ============================================
const CONFIG = {
  subject: "english",
  grade: 8,
  openaiKey: process.env.OPENAI_API_KEY,
  pineconeKey: process.env.PINECONE_API_KEY,
  pineconeEnv: process.env.PINECONE_ENVIRONMENT,
  pineconeIndex: "teachmate-resources",

  // Class 8 Eng Chapters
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
    return;
  }

  for (const chapter of CONFIG.chapters) {
    const chNum = chapter.num.toString().padStart(2, "0");
    const sourceFilename = `hepr1${chNum}.pdf`;
    const sourceFilepath = path.join(sourcePath, sourceFilename);

    const destFilename = `english_8_ch${chNum}_${chapter.title.replace(
      / /g,
      "_"
    )}.pdf`;
    const destFilepath = path.join(destPath, destFilename);

    // Skip if already copied
    if (fs.existsSync(destFilepath)) {
      console.log(`✓ Already exists: ${destFilename}`);
      continue;
    }

    try {
      if (fs.existsSync(sourceFilepath)) {
        fs.copyFileSync(sourceFilepath, destFilepath);
        console.log(`✓ Copied: ${sourceFilename} → ${destFilename}\n`);
      } else {
        console.log(`✗ File not found: ${sourceFilename}\n`);
      }
    } catch (error) {
      console.log(
        `✗ Failed to copy Chapter ${chapter.num}: ${error.message}\n`
      );
    }
  }

  console.log("✅ Copy complete!\n");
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

  for (const file of pdfFiles) {
    console.log(`Processing: ${file}`);

    try {
      const dataBuffer = fs.readFileSync(`data/ncert_pdfs/${file}`);
      const pdfData = await pdfParse(dataBuffer);

      const textFile = file.replace(".pdf", ".txt");
      fs.writeFileSync(`data/extracted_text/${textFile}`, pdfData.text);

      console.log(`✓ Extracted: ${textFile}\n`);
    } catch (error) {
      console.log(`✗ Error extracting ${file}: ${error.message}\n`);
    }
  }

  console.log("✅ Text extraction complete!\n");
}

// ============================================
// STEP 3: CHUNK TEXT INTELLIGENTLY
// ============================================
function smartChunk(text, metadata) {
  // Split by common NCERT section patterns
  // Pattern: "1.1 Section Title" or "EXERCISE 1.1" or "Example"

  const sectionPattern =
    /\n(?=\d+\.\d+\s+[A-Z]|\d+\.\d+\s+[a-z]|EXERCISE|Example|Solution|Note|Key Concept)/g;

  let sections = text.split(sectionPattern);

  // Filter out very small chunks and clean up
  sections = sections
    .map((s) => s.trim())
    .filter((s) => s.length > 200) // Only sections > 200 chars
    .slice(0, 200); // Limit to 200 chunks per chapter (to avoid too much data)

  // Create chunk objects
  const chunks = sections.map((content, idx) => {
    // Extract section number if available
    const sectionMatch = content.match(/^(\d+\.\d+)/);
    const section = sectionMatch
      ? sectionMatch[1]
      : `${metadata.chapter}.${idx}`;

    // Classify content type
    let contentType = "explanation";
    if (content.match(/Exercise|Problem|Question/i)) {
      contentType = "exercise";
    } else if (content.match(/Example|Solution|Solved/i)) {
      contentType = "example";
    } else if (content.match(/Definition|Key Point|Note/i)) {
      contentType = "definition";
    }

    return {
      id: `${metadata.subject}_${metadata.grade}_ch${metadata.chapter}_sec${section.replace(".", "_")}_${idx}`,
      chapter: metadata.chapter,
      section: section,
      content: content.substring(0, 3000), // Limit content size
      contentType: contentType,
      subject: metadata.subject,
      grade: metadata.grade,
      topic: metadata.topic,
    };
  });

  return chunks;
}

async function chunkAllTexts() {
  console.log("✂️ STEP 3: Chunking Text into Sections\n");

  if (!fs.existsSync("data/chunks")) {
    fs.mkdirSync("data/chunks", { recursive: true });
  }

  const textFiles = fs
    .readdirSync("data/extracted_text")
    .filter((f) => f.endsWith(".txt"));
  let totalChunks = 0;

  for (const file of textFiles) {
    // Extract chapter number from filename
    const chapterMatch = file.match(/ch(\d+)/);
    const chapterNum = chapterMatch ? parseInt(chapterMatch[1]) : 0;

    const topic =
      CONFIG.chapters.find((ch) => ch.num === chapterNum)?.title || "Unknown";

    console.log(`Chunking: ${file} (Chapter ${chapterNum}: ${topic})`);

    const text = fs.readFileSync(`data/extracted_text/${file}`, "utf-8");

    const chunks = smartChunk(text, {
      subject: CONFIG.subject,
      grade: CONFIG.grade,
      chapter: chapterNum,
      topic: topic,
    });

    const chunkFile = file.replace(".txt", "_chunks.json");
    fs.writeFileSync(
      `data/chunks/${chunkFile}`,
      JSON.stringify(chunks, null, 2)
    );

    console.log(`✓ Created ${chunks.length} chunks\n`);
    totalChunks += chunks.length;
  }

  console.log(`✅ Total chunks created: ${totalChunks}\n`);
}

// ============================================
// STEP 4: GENERATE EMBEDDINGS
// ============================================
async function generateEmbeddings(text) {
  try {
    const response = await axios.post(
      "https://api.openai.com/v1/embeddings",
      {
        input: text.substring(0, 8000), // OpenAI limit
        model: "text-embedding-ada-002",
      },
      {
        headers: {
          Authorization: `Bearer ${CONFIG.openaiKey}`,
          "Content-Type": "application/json",
        },
      }
    );

    return response.data.data[0].embedding;
  } catch (error) {
    console.error("Error generating embedding:", error.message);
    return null;
  }
}

async function embedAllChunks() {
  console.log("🧠 STEP 4: Generating Embeddings\n");

  if (!fs.existsSync("data/vectors")) {
    fs.mkdirSync("data/vectors", { recursive: true });
  }

  const chunkFiles = fs
    .readdirSync("data/chunks")
    .filter((f) => f.endsWith(".json"));
  let totalEmbedded = 0;

  for (const file of chunkFiles) {
    console.log(`Processing embeddings: ${file}`);

    const chunks = JSON.parse(fs.readFileSync(`data/chunks/${file}`, "utf-8"));
    let embeddedCount = 0;

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];

      // Combine fields for embedding
      const textToEmbed = `${chunk.topic} ${chunk.content.substring(0, 1000)}`;

      const embedding = await generateEmbeddings(textToEmbed);

      if (embedding) {
        chunk.embedding = embedding;
        embeddedCount++;

        // Progress indicator
        if ((i + 1) % 10 === 0) {
          process.stdout.write(`  ${i + 1}/${chunks.length} ✓\r`);
        }
      }

      // Rate limiting (OpenAI: ~3000 requests/min, so 1 request every 20ms)
      if (i % 100 === 0 && i > 0) {
        await new Promise((r) => setTimeout(r, 1000));
      }
    }

    const vectorFile = file.replace("_chunks.json", "_vectors.json");
    fs.writeFileSync(
      `data/vectors/${vectorFile}`,
      JSON.stringify(chunks, null, 2)
    );

    console.log(`✓ Embedded ${embeddedCount}/${chunks.length} chunks\n`);
    totalEmbedded += embeddedCount;
  }

  console.log(`✅ Total embeddings generated: ${totalEmbedded}\n`);
}

// ============================================
// STEP 5: UPLOAD TO PINECONE
// ============================================
async function uploadToPinecone() {
  console.log("🚀 STEP 5: Uploading to Pinecone\n");

  const pinecone = new PineconeClient();

  try {
    await pinecone.init({
      apiKey: CONFIG.pineconeKey,
      environment: CONFIG.pineconeEnv,
    });
  } catch (error) {
    console.error("Error initializing Pinecone:", error.message);
    return;
  }

  const index = pinecone.Index(CONFIG.pineconeIndex);

  const vectorFiles = fs
    .readdirSync("data/vectors")
    .filter((f) => f.endsWith(".json"));
  let totalUploaded = 0;

  for (const file of vectorFiles) {
    console.log(`Uploading vectors: ${file}`);

    const vectors = JSON.parse(
      fs.readFileSync(`data/vectors/${file}`, "utf-8")
    );

    // Filter out vectors without embeddings
    const validVectors = vectors.filter((v) => v.embedding);

    // Convert to Pinecone format
    const pineconeVectors = validVectors.map((v) => ({
      id: v.id,
      values: v.embedding,
      metadata: {
        type: "textbook",
        subject: v.subject,
        grade: v.grade,
        chapter: v.chapter.toString(),
        section: v.section,
        topic: v.topic,
        contentType: v.contentType,
        textPreview: v.content.substring(0, 500),
        curriculum: "CBSE",
      },
    }));

    // Upload in batches of 100
    for (let i = 0; i < pineconeVectors.length; i += 100) {
      const batch = pineconeVectors.slice(i, i + 100);

      try {
        await index.upsert({
          upsertRequest: {
            vectors: batch,
          },
        });

        const uploadedCount = Math.min(i + 100, pineconeVectors.length);
        process.stdout.write(
          `  Uploaded ${uploadedCount}/${pineconeVectors.length} ✓\r`
        );
      } catch (error) {
        console.error(`Error uploading batch: ${error.message}`);
      }
    }

    console.log(`✓ Uploaded ${pineconeVectors.length} vectors\n`);
    totalUploaded += pineconeVectors.length;
  }

  console.log(`✅ Total vectors uploaded to Pinecone: ${totalUploaded}\n`);
}

// ============================================
// STEP 6: TEST QUERIES
// ============================================
async function testQueries() {
  console.log("🧪 STEP 6: Testing Queries\n");

  const pinecone = new PineconeClient();

  await pinecone.init({
    apiKey: CONFIG.pineconeKey,
    environment: CONFIG.pineconeEnv,
  });

  const index = pinecone.Index(CONFIG.pineconeIndex);

  // Test queries for Class 8 English
  const testQueries = [
    "Wit and wisdom",
    "Values and dispositions",
    "Mystery and magic",
    "Environment",
    "Science and curiosity",
  ];

  for (const query of testQueries) {
    console.log(`Testing query: "${query}"`);

    try {
      const embedding = await generateEmbeddings(query);

      if (!embedding) {
        console.log("  ✗ Failed to generate embedding\n");
        continue;
      }

      const results = await index.query({
        queryRequest: {
          vector: embedding,
          topK: 3,
          filter: {
            subject: CONFIG.subject,
            grade: CONFIG.grade,
          },
          includeMetadata: true,
        },
      });

      if (results.matches && results.matches.length > 0) {
        results.matches.forEach((match, idx) => {
          console.log(
            `  ${idx + 1}. Score: ${match.score.toFixed(3)} - ${match.metadata.topic
            }`
          );
        });
      } else {
        console.log("  No matches found");
      }
    } catch (error) {
      console.log(`  Error: ${error.message}`);
    }

    console.log();
  }

  console.log("✅ Query testing complete!\n");
}

// ============================================
// MAIN EXECUTION
// ============================================
async function main() {
  console.log("\n");
  console.log(
    "╔════════════════════════════════════════════════════════════════╗"
  );
  console.log(
    "║  CLASS 8 ENGLISH NCERT → PINECONE AUTOMATED PIPELINE          ║"
  );
  console.log(
    "╚════════════════════════════════════════════════════════════════╝\n"
  );

  try {
    // Step 1: Copy local PDFs
    await copyLocalPDFs();

    // Step 2: Extract
    await extractTextFromPDFs();

    // Step 3: Chunk
    await chunkAllTexts();

    // Step 4: Embed
    await embedAllChunks();

    // Step 5: Upload
    await uploadToPinecone();

    // Step 6: Test
    await testQueries();

    console.log(
      "╔════════════════════════════════════════════════════════════════╗"
    );
    console.log(
      "║  ✅ PIPELINE COMPLETE - Class 8 English indexed in Pinecone! ║"
    );
    console.log(
      "╚════════════════════════════════════════════════════════════════╝\n"
    );
  } catch (error) {
    console.error("❌ Pipeline failed:", error);
    process.exit(1);
  }
}

// Run
main().catch(console.error);
x`x`;
