import dns from "node:dns";
import mongoose from "mongoose";

// Function to connect to the MongoDB database
export const connectDB = async () => {
    try {
        const uri = process.env.MONGODB_URI?.trim();
        const dbName = process.env.MONGODB_DB?.trim() || "chat-app";

        if (!uri) {
            throw new Error("Missing MONGODB_URI in environment variables.");
        }

        mongoose.connection.on("connected", () => console.log("Database Connected"));

        try {
            await mongoose.connect(uri, { dbName });
        } catch (firstError) {
            // Work around Node.js c-ares SRV resolution issues on some Windows/ISP DNS setups
            if (uri.startsWith("mongodb+srv://") && /querySrv/i.test(firstError?.message || "")) {
                console.warn("SRV lookup failed with default DNS; retrying with public DNS (8.8.8.8, 1.1.1.1)...");
                dns.setServers(["8.8.8.8", "1.1.1.1"]);
                await mongoose.connect(uri, { dbName });
            } else {
                throw firstError;
            }
        }
    } catch (error) {
        console.log(error);
        process.exit(1);
    }
};
