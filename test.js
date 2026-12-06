import assert from "node:assert";
import { LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";

const lambda = new LambdaClient({
  region: "ap-south-1",
  credentials: {
    accessKeyId: process.env.EMAIL_CHECK_KEY,
    secretAccessKey: process.env.EMAIL_CHECK_SECRET,
  },
});

const cases = [
  { email: "test@mailinator.com", expected: true },
  { email: "petola5440@dcodesign.com", expected: true },
  { email: "test@gmail.com", expected: false },
  { email: "invalid", expected: false },
];

for (const { email, expected } of cases) {
  const r = await lambda.send(new InvokeCommand({
    FunctionName: "email-domain-check",
    Payload: JSON.stringify({ email }),
  }));

  const { disposable } = JSON.parse(Buffer.from(r.Payload).toString());

  assert.strictEqual(disposable, expected, `${email}: expected ${expected}, got ${disposable}`);
  console.log("PASS", email, disposable);
}
