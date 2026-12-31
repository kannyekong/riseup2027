/**
 * Rise Up 2027 registration receiver.
 * Deploy as a Web App: Execute as Me; access: Anyone.
 * Set SHEET_ID in Script Properties to the destination spreadsheet ID.
 */
function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");
    const properties = PropertiesService.getScriptProperties();
    const spreadsheetId = properties.getProperty("SHEET_ID");
    if (!spreadsheetId) throw new Error("Missing SHEET_ID script property.");

    const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName("Registrations")
      || SpreadsheetApp.openById(spreadsheetId).insertSheet("Registrations");

    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        "Submitted At", "Name", "Gender", "WhatsApp Number", "Email",
        "Occupation", "Describes You", "Other Description", "Breakout Session", "Question"
      ]);
    }

    sheet.appendRow([
      new Date(),
      payload.name || "",
      payload.gender || "",
      payload.whatsapp || "",
      payload.email || "",
      payload.occupation || "",
      payload["describes-you"] || "",
      payload["describes-you-other"] || "",
      payload["breakout-session"] || "",
      payload.question || ""
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: error.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
