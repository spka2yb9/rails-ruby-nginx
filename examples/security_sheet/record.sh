#!/usr/bin/env bash
# 第89章「取引先のチェックシート」の記録。bash security_sheet/record.sh で直接実行する。
# AWSには接続せず、AWSのAPIの代わりをする Moto をDockerで起動する。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export AWS_ACCESS_KEY_ID=dummy AWS_SECRET_ACCESS_KEY=dummy AWS_REGION=ap-northeast-1 AWS_EC2_METADATA_DISABLED=true AWS_PAGER=
# このマシンのAWSの設定と認証情報を読み込まない
export AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_DEFAULT_OUTPUT=json
id=$(docker run -d --rm -p 127.0.0.1::5000 motoserver/moto:latest); trap 'docker rm -f "$id" >/dev/null' EXIT
AWS_ENDPOINT_URL="http://127.0.0.1:$(docker port "$id" 5000/tcp | cut -d: -f2)"; export AWS_ENDPOINT_URL
for _ in {1..100}; do curl -s -o /dev/null "$AWS_ENDPOINT_URL/moto-api/" && break; sleep 0.3; done
# 第76章で作ったDBと同じく、暗号化を指定しない
aws rds create-db-instance --db-instance-identifier events-production --engine mysql --db-instance-class db.m7g.large \
  --allocated-storage 100 --master-username admin --master-user-password "$(openssl rand -hex 12)" >/dev/null
aws s3api create-bucket --bucket events-rosters --create-bucket-configuration LocationConstraint=ap-northeast-1 >/dev/null
# S3は2023年1月から、何も設定しなくても AES256 で暗号化する。Motoにはこのデフォルトがないので、同じ設定を加える
aws s3api put-bucket-encryption --bucket events-rosters \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
# チームの2人は多要素認証を設定している。前にチームを離れた人のユーザーも残っている
seed=$(mktemp)
for user in kato matsumoto ishii; do
  aws iam create-user --user-name "$user" >/dev/null
  aws iam create-login-profile --user-name "$user" --password "$(openssl rand -hex 12)" >/dev/null
  if [[ $user == ishii ]]; then aws iam create-access-key --user-name "$user" >/dev/null; continue; fi
  device=$(aws iam create-virtual-mfa-device --virtual-mfa-device-name "$user" --outfile "$seed" \
    --bootstrap-method Base32StringSeed | jq -r .VirtualMFADevice.SerialNumber)
  aws iam enable-mfa-device --user-name "$user" --serial-number "$device" --authentication-code1 123456 --authentication-code2 654321
done
rm -f "$seed"
aws iam generate-credential-report >/dev/null
region() { sed -n "/^#region $1$/,/^#endregion$/p" "$here/check.sh" | bash | sed 's/^ *//'; }
jq -n --arg db "$(region db)" --arg bucket "$(region bucket)" --arg users "$(region users)" \
  '{db: $db, bucket: $bucket, users: $users}' >"$here/records.json"
