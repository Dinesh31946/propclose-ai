# API Contracts & Webhook Signatures

## 1. Inbound Portal Email Webhook
- Endpoint: POST /api/webhooks/inbound-email
- Source: Cloudflare Email Worker
- Expected JSON Payload:
{
  "broker_id": "uuid-string",
  "sender": "alerts@99acres.com",
  "subject": "New inquiry for 2 BHK in Seawoods",
  "raw_body": "Customer Name: Rahul Sharma\nPhone: +919876543210\nListing: Skyline Tower 2 BHK"
}
- Handler Action: Parse name, clean phone number to international format, insert into leads table with status = 'NEW', trigger WhatsApp initial utility template.

## 2. Meta WhatsApp Inbound Webhook
- Endpoint: GET /api/webhooks/whatsapp (Webhook verification via hub.challenge)
- Endpoint: POST /api/webhooks/whatsapp (Inbound message payload)
- Payload Extract:
{
  "entry": [{
    "changes": [{
      "value": {
        "messages": [{
          "from": "919876543210",
          "id": "wamid.HBg...",
          "text": { "body": "What is the price of the 2 BHK unit?" },
          "type": "text"
        }]
      }
    }]
  }]
}

## 3. Site Visit Confirmation Payload (Google Calendar)
- Trigger: AI detects customer confirmation for a visit slot (e.g., Saturday at 11 AM).
- Google Calendar Event Spec:
  - summary: Site Visit: [Customer Name] - [Property Title]
  - description: Lead Phone: [Phone]\nBudget: [Budget]\nIntent: [Intent]
  - start: ISO 8601 string
  - end: Start time + 45 minutes