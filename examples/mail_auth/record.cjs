// 第54章の確認メールを、DNSに登録した情報と送信元を変えながら、受信側のメールサーバーと同じ方法で判定する。
// DNSの代わりに下の表を使うので、外部には接続しない。
const { generateKeyPairSync } = require('node:crypto')
const { readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { authenticate } = require('mailauth')
const { dkimSign } = require('mailauth/lib/dkim/sign')

const ours = 'events.example.com'
const theirs = 'mail.haishin.example'
const mail = JSON.parse(readFileSync(join(__dirname, '../confirmation_mail/records.json'))).views.both.source.replace(/\r?\n/g, '\r\n')

const key = () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })
  return { privateKey, record: `v=DKIM1; k=rsa; p=${publicKey.toString('base64')}` }
}
const keys = { app: key(), haishin: key() }
const spf = { [ours]: 'v=spf1 ip4:203.0.113.10 -all' }
const dkim = { [`app._domainkey.${ours}`]: keys.app.record, [`haishin._domainkey.${ours}`]: keys.haishin.record }
const dmarc = { [`_dmarc.${ours}`]: `v=DMARC1; p=reject; rua=mailto:dmarc@${ours}` }
// 配信サービスは、自分のドメインのSPFだけを登録している。
const service = { [theirs]: 'v=spf1 ip4:198.51.100.0/27 -all' }

const settings = { none: {}, spf, unsigned: { ...spf, ...dmarc }, all: { ...spf, ...dkim, ...dmarc } }
const senders = {
  app: { ip: '203.0.113.10', helo: `mail.${ours}`, sender: `booking@${ours}`, selector: 'app' },
  haishin: { ip: '198.51.100.20', helo: theirs, sender: `bounce-1@${theirs}`, selector: 'haishin' },
  forwarded: { ip: '192.0.2.25', helo: 'mx.tensou.example', sender: `booking@${ours}`, selector: 'app' },
  forged: { ip: '192.0.2.66', helo: 'pc.warumono.example', sender: `booking@${ours}` },
}

async function main() {
  const results = []
  for (const [setting, records] of Object.entries(settings)) {
    const zone = { ...records, ...service }
    const resolver = async (name, type) => {
      if (type === 'TXT' && zone[name]) return [[zone[name]]]
      throw Object.assign(new Error('NXDOMAIN'), { code: 'ENOTFOUND' })
    }
    for (const [sender, { selector, ...smtp }] of Object.entries(senders)) {
      let message = mail
      if (setting === 'all' && selector) {
        const { signatures, errors } = await dkimSign(mail, {
          signTime: new Date('2027-05-25T12:04:00Z'),
          signatureData: [{ signingDomain: ours, selector, privateKey: keys[selector].privateKey }],
        })
        if (errors.length) throw errors[0].err
        message = signatures + mail
      }
      const checked = await authenticate(message, { ...smtp, mta: 'mx.uketori.example', resolver, disableArc: true, disableBimi: true })
      const [signature] = checked.dkim.results
      results.push({
        setting,
        sender,
        spf: { result: checked.spf.status.result, domain: checked.spf.domain },
        dkim: { result: signature.status.result, domain: signature.signingDomain ?? null },
        dmarc: { result: checked.dmarc.status.result, policy: checked.dmarc.policy ?? null },
        header: checked.headers.slice(checked.headers.indexOf('Authentication-Results')).trim().replace(/header\.b=[^\s;]+/g, 'header.b=…').replace(/\r/g, ''),
      })
    }
  }
  const { version } = JSON.parse(readFileSync(require.resolve('mailauth/package.json')))
  const zone = { ...spf, ...dkim, ...dmarc }
  for (const name of Object.keys(dkim)) zone[name] = `${zone[name].slice(0, 36)}…`
  writeFileSync(join(__dirname, 'records.json'), JSON.stringify({ mailauth: version, zone, results }, null, 2) + '\n')
  for (const r of results) console.log(r.setting, r.sender, r.spf.result, r.spf.domain, '|', r.dkim.result, r.dkim.domain, '|', r.dmarc.result, r.dmarc.policy)
}
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
