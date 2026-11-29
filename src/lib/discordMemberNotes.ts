import "server-only";
import { adminDB } from "@/utiils/firebaseAdmin";

export const memberNotes = (guildId: string) => adminDB.collection("discordGuildMemberNotes").doc(guildId).collection("members");

export async function readMemberNotes(guildId: string) {
    const snapshot = await memberNotes(guildId).get();
    return snapshot.docs.map(doc => ({ id: doc.id, text: String(doc.data().text ?? ""), name: String(doc.data().name ?? "알 수 없음"), username: String(doc.data().username ?? "") }));
}
