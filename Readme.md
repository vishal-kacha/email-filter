Full setup for the email domain check (direct invoke only)

**0. Variables** (rerun in any new terminal)
```bash
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
BUCKET=email-domains-${ACCOUNT_ID:0:5}
```

**1. Bucket**
```bash
aws s3 mb s3://$BUCKET --region ap-south-1
```

**2. Role**
```bash
aws iam create-role --role-name email-check-role \
  --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'

aws iam attach-role-policy --role-name email-check-role \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole

aws iam put-role-policy --role-name email-check-role --policy-name s3 \
  --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":[\"s3:GetObject\",\"s3:PutObject\"],\"Resource\":\"arn:aws:s3:::$BUCKET/*\"}]}"
```

**3. Check function code** (`check/index.mjs`)
```js
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";

const s3 = new S3Client({});
let domains;
let loadedAt = 0;

const load = async () => {
  const res = await s3.send(new GetObjectCommand({ Bucket: process.env.BUCKET, Key: "domains.txt" }));
  const text = await res.Body.transformToString();
  domains = new Set(text.split("\n").map((d) => d.trim().toLowerCase()).filter(Boolean));
  loadedAt = Date.now();
};

export const handler = async (event) => {
  if (!domains || Date.now() - loadedAt > 86400000) await load();
  const domain = (event.email || "").split("@")[1]?.toLowerCase();
  return { disposable: domains.has(domain) };
};
```

Zip it:
```bash
cd check && zip ../check.zip index.mjs && cd ..
```

**4. Lambdas**
```bash
aws lambda create-function --function-name email-domains-refresh --runtime nodejs20.x \
  --handler index.handler --role arn:aws:iam::${ACCOUNT_ID}:role/email-check-role \
  --zip-file fileb://refresh.zip --timeout 30 --region ap-south-1 \
  --environment "Variables={BUCKET=$BUCKET}"

aws lambda create-function --function-name email-domain-check --runtime nodejs20.x \
  --handler index.handler --role arn:aws:iam::${ACCOUNT_ID}:role/email-check-role \
  --zip-file fileb://check.zip --timeout 10 --region ap-south-1 \
  --environment "Variables={BUCKET=$BUCKET}"
```

**5. Midnight IST schedule + first refresh**
```bash
aws events put-rule --name email-domains-daily \
  --schedule-expression "cron(30 18 * * ? *)" --region ap-south-1

aws lambda add-permission --function-name email-domains-refresh --statement-id events \
  --action lambda:InvokeFunction --principal events.amazonaws.com \
  --source-arn arn:aws:events:ap-south-1:${ACCOUNT_ID}:rule/email-domains-daily \
  --region ap-south-1

aws events put-targets --rule email-domains-daily --region ap-south-1 \
  --targets "Id=1,Arn=arn:aws:lambda:ap-south-1:${ACCOUNT_ID}:function:email-domains-refresh"

aws lambda invoke --function-name email-domains-refresh --region ap-south-1 out.json
```

**6. Test**
```bash
aws lambda invoke --function-name email-domain-check --region ap-south-1 \
  --cli-binary-format raw-in-base64-out --payload '{"email":"test@mailinator.com"}' out.json
cat out.json
```

**7. Caller user for your apps**
```bash
aws iam create-user --user-name email-check-caller

aws iam put-user-policy --user-name email-check-caller --policy-name invoke \
  --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"lambda:InvokeFunction\",\"Resource\":\"arn:aws:lambda:ap-south-1:${ACCOUNT_ID}:function:email-domain-check\"}]}"

aws iam create-access-key --user-name email-check-caller
```

**8. GitHub deploy user**
```bash
aws iam create-user --user-name github-deploy

aws iam put-user-policy --user-name github-deploy --policy-name deploy \
  --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"lambda:UpdateFunctionCode\",\"Resource\":\"arn:aws:lambda:ap-south-1:${ACCOUNT_ID}:function:email-*\"}]}"

aws iam create-access-key --user-name github-deploy

gh secret set AWS_ACCESS_KEY_ID
gh secret set AWS_SECRET_ACCESS_KEY
```

**9. Redeploy** (after changing `check/index.mjs`)
```bash
cd check && zip ../check.zip index.mjs && cd ..
aws lambda update-function-code --function-name email-domain-check \
  --zip-file fileb://check.zip --region ap-south-1
```
