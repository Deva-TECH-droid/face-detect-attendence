const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bodyParser = require('body-parser');

const mongoURI = "mongodb+srv://faceenroll_user:FaceEnroll123@cluster0.4mmfsln.mongodb.net/faceenrollDB?retryWrites=true&w=majority";




const app = express();
const PORT = 5001;

app.use(cors());
app.use(bodyParser.json());

/* ===================== MongoDB Connection ===================== */
mongoose.connect(mongoURI)
  .then(() => console.log("MongoDB connected"))
  .catch(err => console.error("MongoDB connection error:", err));

/* ===================== Student Schema ===================== */
const studentSchema = new mongoose.Schema({
  name: String,
  usn: String,
  age: String,
  course: String,
  phone: String,
  enrolledAt: { type: Date, default: Date.now }
});

const Student = mongoose.model('Student', studentSchema);

/* ===================== Student APIs ===================== */
app.post('/api/students', async (req, res) => {
  const { name, usn, age, course, phone } = req.body;

  if (!name || !usn || !age || !course || !phone) {
    return res.status(400).json({ message: "All fields are required" });
  }

  try {
    const newStudent = new Student({ name, usn, age, course, phone });
    await newStudent.save();
    res.status(200).json({ message: "Student saved to database!" });
  } catch (err) {
    console.error("Error saving student:", err);
    res.status(500).json({ message: "Failed to save student" });
  }
});

app.get('/api/students', async (req, res) => {
  try {
    const students = await Student.find().sort({ enrolledAt: -1 });
    res.json(students);
  } catch (err) {
    console.error("Error fetching students:", err);
    res.status(500).json({ message: "Failed to fetch students" });
  }
});

/* ===================== Attendance Log ===================== */
const attendanceLogSchema = new mongoose.Schema({
  usn: String,
  name: String,
  course: String,
  recognizedAt: { type: Date, default: Date.now }
});

const AttendanceLog = mongoose.model('AttendanceLog', attendanceLogSchema);

app.get('/api/attendance', async (req, res) => {
  try {
    const logs = await AttendanceLog.find().sort({ recognizedAt: -1 });
    res.json(logs);
  } catch (err) {
    console.error("Error fetching logs:", err);
    res.status(500).json({ message: "Failed to fetch attendance logs" });
  }
});

app.post('/api/attendance', async (req, res) => {
  const { usn, name, course, recognizedAt } = req.body;

  if (!usn) {
    return res.status(400).json({ message: "USN is required" });
  }

  try {
    const student = await Student.findOne({ usn });

    if (!student && (!name || !course)) {
      return res.status(404).json({ message: "Student not found and insufficient data" });
    }

    const today = new Date().toISOString().split('T')[0];

    const existingLog = await AttendanceLog.findOne({
      usn,
      recognizedAt: {
        $gte: new Date(today),
        $lt: new Date(new Date(today).setDate(new Date(today).getDate() + 1))
      }
    });

    if (existingLog) {
      return res.status(400).json({ message: "Attendance already recorded today" });
    }

    const log = new AttendanceLog({
      usn,
      name: student ? student.name : name,
      course: student ? student.course : course,
      recognizedAt: recognizedAt ? new Date(recognizedAt) : new Date()
    });

    await log.save();
    res.status(200).json({ message: "Attendance logged successfully" });

  } catch (err) {
    console.error("Error logging attendance:", err);
    res.status(500).json({ message: "Failed to log attendance" });
  }
});

/* ===================== Admin Schema ===================== */
const AdminSchema = new mongoose.Schema({
  username: String,
  email: String,
  password: String
});

const Admin = mongoose.model("Admin", AdminSchema);

app.post("/signup", async (req, res) => {
  const { username, email, password } = req.body;

  try {
    const existingAdmin = await Admin.findOne({ email });
    if (existingAdmin) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const newAdmin = new Admin({ username, email, password });
    await newAdmin.save();

    res.status(201).json({ message: "Admin created successfully" });
  } catch (err) {
    console.error("Signup error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

app.post("/signin", async (req, res) => {
  const { email, password } = req.body;

  try {
    const admin = await Admin.findOne({ email });
    if (!admin) return res.status(404).json({ message: "Admin not found" });
    if (admin.password !== password) {
      return res.status(401).json({ message: "Invalid password" });
    }

    res.status(200).json({
      message: "Signin successful",
      admin: { username: admin.username, email: admin.email }
    });

  } catch (err) {
    console.error("Signin error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

/* ===================== Period-wise Attendance ===================== */
const periodwiseAttendanceLogSchema = new mongoose.Schema({
  usn: String,
  name: String,
  course: String,
  period: String,
  recognizedAt: { type: Date, default: Date.now }
});

const PeriodwiseAttendanceLog = mongoose.model(
  'PeriodwiseAttendanceLog',
  periodwiseAttendanceLogSchema
);

function getPeriodForCurrentTime(currentTime) {
  const h = currentTime.getHours();
  const m = currentTime.getMinutes();

  if (h === 9) return 'Java';
  if (h === 10 && m >= 10) return 'Python';
  if (h === 11 && m >= 20) return 'Networking';
  if (h === 12 && m >= 30) return 'AI/ML';
  if (h === 18 && m >= 30) return 'React';

  return 'No Period';
}

app.post('/api/periodwise-attendance', async (req, res) => {
  const { usn, recognizedAt } = req.body;

  if (!usn) {
    return res.status(400).json({ message: "USN is required" });
  }

  try {
    const student = await Student.findOne({ usn });
    if (!student) return res.status(404).json({ message: "Student not found" });

    const now = recognizedAt ? new Date(recognizedAt) : new Date();
    const period = getPeriodForCurrentTime(now);

    if (period === 'No Period') {
      return res.status(400).json({ message: "No valid class period" });
    }

    const today = new Date(now.toISOString().split('T')[0]);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const existingLog = await PeriodwiseAttendanceLog.findOne({
      usn,
      period,
      recognizedAt: { $gte: today, $lt: tomorrow }
    });

    if (existingLog) {
      return res.status(400).json({ message: "Attendance already recorded" });
    }

    const log = new PeriodwiseAttendanceLog({
      usn,
      name: student.name,
      course: student.course,
      period,
      recognizedAt: now
    });

    await log.save();
    res.status(200).json({ message: "Period-wise attendance recorded", log });

  } catch (err) {
    console.error("Error logging period-wise attendance:", err);
    res.status(500).json({ message: "Internal server error" });
  }
});

app.get('/api/periodwise-attendance', async (req, res) => {
  try {
    const logs = await PeriodwiseAttendanceLog.find().sort({ recognizedAt: -1 });
    res.json(logs);
  } catch (err) {
    console.error("Error fetching periodwise logs:", err);
    res.status(500).json({ message: "Failed to fetch logs" });
  }
});

/* ===================== Server ===================== */
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
