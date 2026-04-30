import mongoose from "mongoose";

export const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/simple_app";

export async function connectDb() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
}

