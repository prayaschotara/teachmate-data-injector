// Script to insert chapters into MongoDB
const mongoose = require("mongoose");
require("dotenv").config();

// ============================================
// CHAPTER SCHEMA
// ============================================
const chapterSchema = new mongoose.Schema(
    {
        chapter_name: {
            type: String,
            required: [true, "Chapter name is required"],
            trim: true,
        },
        subject_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Subject",
            required: [true, "Subject ID is required"],
        },
        subject_name: {
            type: String,
            required: [true, "Subject name is required"],
            trim: true,
        },
        grade_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Grade",
            required: [true, "Grade ID is required"],
        },
        grade_name: {
            type: String,
            required: [true, "Grade name is required"],
            trim: true,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
    },
    {
        timestamps: true,
        collection: "chapters",
    }
);

chapterSchema.index({ subject_id: 1, grade_id: 1 });
chapterSchema.index({ chapter_name: 1, subject_id: 1 }, { unique: true });

const Chapter = mongoose.model("Chapter", chapterSchema);

// ============================================
// CONFIG
// ============================================
const CONFIG = {
    mongoUri: process.env.MONGODB_URI || "mongodb://localhost:27017/teachmate",
    subject: "english",
    grade: 8,

    // Class 8 English Chapters
    chapters: [
        { num: 1, title: "WIT AND WISDOM" },
        { num: 2, title: "VALUES AND DISPOSITIONS" },
        { num: 3, title: "MYSTERY AND MAGIC" },
        { num: 4, title: "ENVIRONMENT" },
        { num: 5, title: "SCIENCE AND CURIOSITY" },
    ],
};

// ============================================
// HELPER FUNCTIONS
// ============================================

// Get or create Subject
async function getOrCreateSubject(subjectName) {
    const Subject = mongoose.model(
        "Subject",
        new mongoose.Schema({
            name: String,
            isActive: { type: Boolean, default: true },
        }, { timestamps: true, collection: "subjects" })
    );

    let subject = await Subject.findOne({ name: subjectName });

    if (!subject) {
        subject = await Subject.create({
            name: subjectName,
            isActive: true,
        });
        console.log(`✓ Created subject: ${subjectName} (ID: ${subject._id})`);
    } else {
        console.log(`✓ Found existing subject: ${subjectName} (ID: ${subject._id})`);
    }

    return subject;
}

// Get or create Grade
async function getOrCreateGrade(gradeName) {
    const Grade = mongoose.model(
        "Grade",
        new mongoose.Schema({
            name: String,
            level: Number,
            isActive: { type: Boolean, default: true },
        }, { timestamps: true, collection: "grades" })
    );

    let grade = await Grade.findOne({ name: gradeName });

    if (!grade) {
        grade = await Grade.create({
            name: gradeName,
            level: parseInt(gradeName.replace(/\D/g, "")),
            isActive: true,
        });
        console.log(`✓ Created grade: ${gradeName} (ID: ${grade._id})`);
    } else {
        console.log(`✓ Found existing grade: ${gradeName} (ID: ${grade._id})`);
    }

    return grade;
}

// ============================================
// INSERT CHAPTERS
// ============================================
async function insertChapters() {
    console.log("\n📚 Inserting Chapters into MongoDB\n");
    console.log("─".repeat(60));

    try {
        // Connect to MongoDB
        console.log("\n🔌 Connecting to MongoDB...");
        await mongoose.connect(CONFIG.mongoUri, { dbName: "teachmate-ai" });
        console.log(`✓ Connected to: ${CONFIG.mongoUri}\n`);

        // Get or create Subject and Grade
        const subject = await getOrCreateSubject(CONFIG.subject);
        const grade = await getOrCreateGrade(`Grade ${CONFIG.grade}`);

        console.log("\n📝 Inserting chapters...\n");

        let insertedCount = 0;
        let skippedCount = 0;
        let updatedCount = 0;

        for (const chapter of CONFIG.chapters) {
            const chapterData = {
                chapter_name: chapter.title,
                subject_id: subject._id,
                subject_name: subject.name,
                grade_id: grade._id,
                grade_name: grade.name,
                isActive: true,
            };

            try {
                // Check if chapter already exists
                const existingChapter = await Chapter.findOne({
                    chapter_name: chapter.title,
                    subject_id: subject._id,
                });

                if (existingChapter) {
                    // Update existing chapter
                    await Chapter.updateOne(
                        { _id: existingChapter._id },
                        { $set: chapterData }
                    );
                    console.log(`↻ Updated: Chapter ${chapter.num} - ${chapter.title}`);
                    updatedCount++;
                } else {
                    // Insert new chapter
                    const newChapter = await Chapter.create(chapterData);
                    console.log(`✓ Inserted: Chapter ${chapter.num} - ${chapter.title} (ID: ${newChapter._id})`);
                    insertedCount++;
                }
            } catch (error) {
                if (error.code === 11000) {
                    console.log(`⚠ Skipped (duplicate): Chapter ${chapter.num} - ${chapter.title}`);
                    skippedCount++;
                } else {
                    console.error(`✗ Error inserting Chapter ${chapter.num}: ${error.message}`);
                }
            }
        }

        console.log("\n─".repeat(60));
        console.log("\n📊 Summary:");
        console.log(`   Inserted: ${insertedCount}`);
        console.log(`   Updated: ${updatedCount}`);
        console.log(`   Skipped: ${skippedCount}`);
        console.log(`   Total: ${CONFIG.chapters.length}`);

        // Display all chapters
        console.log("\n📋 All Chapters in Database:\n");
        const allChapters = await Chapter.find({
            subject_id: subject._id,
            grade_id: grade._id,
        }).sort({ chapter_name: 1 });

        allChapters.forEach((ch, idx) => {
            console.log(`   ${idx + 1}. ${ch.chapter_name}`);
            console.log(`      Subject: ${ch.subject_name} | Grade: ${ch.grade_name}`);
            console.log(`      ID: ${ch._id} | Active: ${ch.isActive}`);
            console.log();
        });

        console.log("─".repeat(60));

    } catch (error) {
        console.error("\n❌ Error:", error.message);
        throw error;
    } finally {
        // Close connection
        await mongoose.connection.close();
        console.log("\n✓ MongoDB connection closed\n");
    }
}

// ============================================
// VERIFY CHAPTERS
// ============================================
async function verifyChapters() {
    console.log("\n🔍 Verifying Chapters in MongoDB\n");
    console.log("─".repeat(60));

    try {
        await mongoose.connect(CONFIG.mongoUri);
        console.log(`✓ Connected to: ${CONFIG.mongoUri}\n`);

        const totalChapters = await Chapter.countDocuments();
        console.log(`Total chapters in database: ${totalChapters}`);

        const activeChapters = await Chapter.countDocuments({ isActive: true });
        console.log(`Active chapters: ${activeChapters}`);

        const englishChapters = await Chapter.countDocuments({
            subject_name: CONFIG.subject
        });
        console.log(`English chapters: ${englishChapters}`);

        const grade8Chapters = await Chapter.countDocuments({
            grade_name: `Grade ${CONFIG.grade}`
        });
        console.log(`Grade 8 chapters: ${grade8Chapters}\n`);

        console.log("─".repeat(60));

    } catch (error) {
        console.error("\n❌ Error:", error.message);
        throw error;
    } finally {
        await mongoose.connection.close();
        console.log("\n✓ MongoDB connection closed\n");
    }
}

// ============================================
// MAIN EXECUTION
// ============================================
async function main() {
    console.log("\n");
    console.log("╔════════════════════════════════════════════════════════════════╗");
    console.log("║           INSERT CHAPTERS INTO MONGODB                         ║");
    console.log("╚════════════════════════════════════════════════════════════════╝");

    // Check MongoDB URI
    if (!CONFIG.mongoUri) {
        console.log("\n❌ Error: MONGODB_URI not found in .env file");
        console.log("   Please add your MongoDB connection string to .env file:");
        console.log("   MONGODB_URI=mongodb://localhost:27017/teachmate\n");
        process.exit(1);
    }

    try {
        // Insert chapters
        await insertChapters();

        // Verify insertion
        await verifyChapters();

        console.log("╔════════════════════════════════════════════════════════════════╗");
        console.log("║  ✅ CHAPTERS INSERTED SUCCESSFULLY!                           ║");
        console.log("╚════════════════════════════════════════════════════════════════╝\n");

    } catch (error) {
        console.error("❌ Script failed:", error);
        process.exit(1);
    }
}

// Run script
main().catch(console.error);
