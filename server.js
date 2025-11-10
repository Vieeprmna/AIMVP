import express from "express";
import mysql from "mysql2";
import bodyParser from "body-parser";
import dotenv from "dotenv";
import { GoogleGenerativeAI } from "@google/generative-ai";
import cors from "cors";

dotenv.config();
const app = express();
app.use(bodyParser.json());
app.use(cors());

// 🔗 Koneksi MySQL
const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "", // sesuai database mysql 
  database: "db_mvp"
});

db.connect(err => {
  if (err) throw err;
  console.log("MySQL Connected...");
});

// Setup Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

// Fungsi cek kategori pertanyaan
function detectCategory(question) {
  question = question.toLowerCase();
  if (question.includes("guru") || question.includes("jurusan")) return "guru";
  if (question.includes("ruangan") || question.includes("lab") || question.includes("kelas")) return "ruangan";
  if (question.includes("ekskul") || question.includes("ekstrakurikuler")) return "ekskul";
  return "informasi";
}

// Endpoint Tanya AI
app.post("/ask", (req, res) => {
  const { question } = req.body;
  const category = detectCategory(question);

  let sql = "";
  let values = [];

  if (category === "guru") {
    sql = "SELECT nama, jurusan, mata_pelajaran FROM guru WHERE ? LIKE CONCAT('%', jurusan, '%')";
    values = [question];
  } else if (category === "ruangan") {
    sql = "SELECT nama_ruangan, lokasi, keterangan FROM ruangan";
    values = [];
  } else if (category === "ekskul") {
    sql = "SELECT nama, pembina, jadwal FROM ekstrakurikuler";
    values = [];
  } else {
    sql = "SELECT jawaban FROM informasi WHERE ? LIKE CONCAT('%', pertanyaan, '%') LIMIT 1";
    values = [question];
  }

  db.query(sql, values, async (err, result) => {
    if (err) throw err;

    let context = "Maaf, aku belum punya informasi tentang itu.";
    if (result.length > 0) {
      if (category === "guru") {
        context = result.map(g => `${g.nama} (jurusan ${g.jurusan}, mengajar ${g.mata_pelajaran})`).join(", ");
      } else if (category === "ruangan") {
        context = result.map(r => `${r.nama_ruangan} (${r.lokasi}): ${r.keterangan}`).join(" | ");
      } else if (category === "ekskul") {
        context = result.map(e => `${e.nama} dipandu oleh ${e.pembina}, jadwal ${e.jadwal}`).join(" | ");
      } else {
        context = result[0].jawaban;
      }
    }

    try {
      const prompt = `
        Nama Kamu adalah MVP AI untuk membantu menjawab pertanyaan tentang seputar informasi sekolah MVP.
        Pertanyaan siswa: "${question}" 
        Informasi sekolah yang ditemukan: "${context}" 
        Jawablah dengan bahasa singkat, sopan, dan jelas.
      `;

      const response = await model.generateContent(prompt);
      const answer = response.response.candidates[0].content.parts[0].text;

      res.json({ answer });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Error dari Gemini" });
    }
  });
});

app.listen(3000, () => console.log("Server nyala di port 3000"));
