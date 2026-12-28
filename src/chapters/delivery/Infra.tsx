import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { accessData, type List } from '../../labs/delivery/access'
import { block, infraData, outsideLines, plans, type Change, type Drift, type Scene, type Target, type Way } from '../../labs/delivery/infra'
import type { Moment } from '../../labs/delivery/secrets'
import { AccessLab, ChangeLab, DriftLab, SceneLab, TargetLab, WayLab } from './InfraLab'
import { Secrets } from './Secrets'
import { SecretsLab } from './SecretsLab'
import app01 from '../../../examples/infra/nginx/app01.conf?raw'
import app02 from '../../../examples/infra/nginx/app02.conf?raw'
import events from '../../../examples/infra/nginx/events.conf?raw'
import applyRb from '../../../examples/infra/nginx/apply.rb?raw'
import app from '../../../examples/infra/tf/app.tf?raw'
import db from '../../../examples/infra/db/db.tf?raw'
import writeOnly from '../../../examples/infra/changes/db_write_only.tf?raw'
import moved from '../../../examples/infra/changes/moved.tf?raw'
import backend from '../../../examples/infra/changes/backend.tf?raw'
import ecs from '../../../examples/infra/changes/ecs.tf?raw'
import importing from '../../../examples/infra/changes/import.tf?raw'
import userData from '../../../examples/server_access/user_data.yaml?raw'
import sudoers from '../../../examples/server_access/deploy_sudo?raw'

const { texts, lock } = infraData
/** planの出力は、値の位置をそろえる空白を1つに詰めて載せる */
const tight = (text: string) => text.replace(/^ {4,}/gm, '    ').replace(/ +=/g, ' =')
const onlyIn = (a: string, b: string) =>
  a
    .split('\n')
    .filter((l) => l.trim() && !/#(end)?region/.test(l) && !b.includes(l))
    .map((l) => l.trim())
    .join('\n')
const sg = 'sg-00000000000000001'

export function Infra({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [way, setWay] = useState<Way>('runbook')
  const [change, setChange] = useState<Change>('add')
  const [drift, setDrift] = useState<Drift>('rule_changed')
  const [scene, setScene] = useState<Scene>('first_time')
  const [list, setList] = useState<List>('now_app03')
  const [moment, setMoment] = useState<Moment>('started')
  const [picked, setPicked] = useState<Target[]>(['rules'])
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <WayLab way={way} select={setWay} />
        ) : tab === 1 ? (
          <ChangeLab change={change} select={setChange} />
        ) : tab === 2 ? (
          <DriftLab drift={drift} select={setDrift} />
        ) : tab === 3 ? (
          <SceneLab scene={scene} select={setScene} />
        ) : tab === 4 ? (
          <AccessLab list={list} select={setList} />
        ) : tab === 5 ? (
          <SecretsLab moment={moment} select={setMoment} />
        ) : (
          <TargetLab picked={picked} select={setPicked} />
        )}
      </Panel>
      <Reading id="76" tab={tab}>
        <>
          <h2>名簿のアップロードが3回に1回失敗する</h2>
          <p>
            主催者から「名簿をアップロードすると、ときどき413のエラーになる」と連絡がありました。同じファイルをもう一度アップロードすると、成功することもあります。名簿の上限は第63章で10MBに変えてあり、送っている名簿は2MBです。
          </p>
          <p>
            2MBの名簿を続けて6回送り、どのサーバーに届いたかを調べました。失敗したのはapp03に届いた2回だけです。
          </p>
          <h3>手順書に書かれていない変更</h3>
          <p>
            app03のNginxには名簿の上限の設定がありませんでした。第63章で問題を直した日、担当者はapp01とapp02に接続し、設定ファイルを直接書き換えました。手順書には書き足していません。app03はその手順書のとおりに作ったサーバーです。
          </p>
          {show('app01を複製して作る', () => setWay('copy'))}
          <p>
            EC2ではサーバーのディスクの内容をAMI（Amazon Machine
            Image）として保存し、同じ内容のサーバーを作れます。app01の複製をapp03として使う方法を試すと、名簿は3台とも成功しました。ところが、app01だけに残っていた設定もapp03に加わりました。
          </p>
          <CodeBlock title="app01とapp02の設定を比べ、app01だけにあった行" lang="nginx" code={onlyIn(app01, app02)} />
          <p>
            申し込みのエラーを調べた日に加えた設定です。<code>log_format</code> でログの形式を決め、<code>$request_body</code>{' '}
            でリクエストの本文まで出力しています。申し込みの本文には参加者の名前とメールアドレスが入っています。複製を使うと、app03のログにも残るようになります。コメントには「終わったら消す」とありますが、調査が終わったのかは、設定を見ても分かりません。
          </p>
          <h3>設定をリポジトリに置く</h3>
          <p>
            複製は使わず、Nginxの設定ファイルをGitのリポジトリに置き、3台とも同じファイルから作るようにします。申し込みの本文を出力する設定は、調査が終わったことを担当者に確認したので、このファイルには入れません。app01には参加者の名前とメールアドレスを出力したログが残っているので、そのファイルも削除します。
          </p>
          {show('リポジトリのファイルから作る', () => setWay('file'))}
          <CodeBlock title="nginx/events.conf（名簿の上限の部分）" lang="nginx" code={extractRegion(events, 'rosters')} />
          <p>
            変更するときは、サーバーではなくこのファイルを直し、プルリクエストを作ります。サーバーに反映する前に、ほかの人が差分を読めます。誰が、いつ、何のために変えたかはコミットに残ります。サーバーを追加するときも同じファイルを使います。
          </p>
          <p>
            サーバーやネットワークの構成をファイルに書き、そのファイルを使って作ることを、Infrastructure as
            Code（IaC）と呼びます。
          </p>
          <h3>設定がある場所</h3>
          <p>アプリを動かすために必要な設定は3つの場所に分かれています。</p>
          <Rows
            label="設定がある場所と、使うツール"
            columns={['場所', '設定の例', '使うツール']}
            rows={[
              ['サーバーの外', 'サーバーの大きさ、セキュリティグループ、ロードバランサーの転送先、DB', 'Terraform'],
              ['サーバーの中', 'Nginx、systemd、OSのパッケージ', 'cloud-init、Ansible'],
              ['アプリ', 'リリース、gem', 'Capistrano（第69章）、コンテナのイメージ（第75章）'],
            ]}
          />
          <p>
            まだ説明していないツールは後の節で順に使います。最初に、サーバーの外の設定をファイルに書きます。
          </p>
          <h3>動いているサーバーを比べる</h3>
          <p>
            コードにする前に、今の3台がどれだけ違うかを調べます。第62章で使った <code>nginx -T</code>{' '}
            は、Nginxが読み込む設定をすべて表示します。サーバーごとに出力をファイルに保存し、3つを比べます。
          </p>
          <Shell
            title="3台のNginxの設定が同じかを調べる"
            code={`for server in app01 app02 app03; do\n  ssh $server sudo nginx -T > $server.txt\ndone\nsha256sum app01.txt app02.txt app03.txt\ndiff app01.txt app03.txt`}
          />
          <p>
            <code>for</code> から <code>done</code>{' '}
            までを、サーバーの名前を変えながら3回実行します。<code>sha256sum</code>{' '}
            はファイルの内容から64文字の値を計算します。内容が1文字でも違うと、値は変わります。値が違うファイルがあれば、
            <code>diff</code> で違う行を表示します。
          </p>
          <p>
            OSのパッケージとバージョン、systemdの設定、環境変数の名前も、同じように比べます。設定には認証情報が書かれていることがあるので、調べ終わったら保存したファイルを消します。
          </p>
          <Decision
            label="1台だけ9時間ずれている"
            hint="社員の勤怠を集計するアプリを4台のサーバーで動かしています。夜間の集計が1台だけ9時間ずれた時刻に動いていました。調べると、そのサーバーだけタイムゾーンがUTCです。4台とも同じ手順書で別々の年に作っています。最初に何をしますか。"
            depends="今夜の集計までに残っている時間で決めます。4台を比べ終えられないなら、先に1台を直し、翌日に4台を比べます。"
            options={[
              [
                'そのサーバーのタイムゾーンを直し、今夜の集計に間に合わせる',
                '今夜の集計は正しい時刻に動きます。手順書が間違っているのか、作業を抜かしたのかが分からないままだと、次に作るサーバーでも同じことが起こります。直した内容を記録し、翌日に原因を調べます。',
                true,
              ],
              [
                '4台の設定を比べ、違うものをすべて書き出す',
                'タイムゾーンのほかにも違う設定があるかもしれません。一覧にすれば、手順書の誤りと作業の抜けを分けられます。今夜の集計までに終わらないなら、先に1台を直します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>サーバーを追加する前に、変更の一覧を読む</h2>
          <p>
            TerraformはAWSなどの構成をファイルに書き、そのとおりに作るツールです。ファイルの拡張子は <code>.tf</code>{' '}
            です。本番の構成を変える前に、同じ構成の確認用の環境を新しく作り、そこで使い方を確かめます。最初に、app01とapp02に設定するセキュリティグループを書きました。
          </p>
          <CodeBlock title="app.tf（セキュリティグループ）" lang="tf" code={extractRegion(app, 'group')} />
          <p>
            Terraformで作る対象をリソースと呼びます。<code>resource</code>{' '}
            の後にはリソースの種類と名前を書きます。1つ目はセキュリティグループ、2つ目はそこに追加するルールです。
          </p>
          <p>
            <code>vpc_id</code>{' '}
            はセキュリティグループを作るVPCの指定です。VPCはAWSの中に作る専用のネットワークで、第61章のサブネットはその一部です。
          </p>
          <p>
            <code>cidr_ipv4</code> は接続を許可するIPアドレスの範囲、<code>from_port</code> と <code>to_port</code>{' '}
            は許可するポートの最初と最後の番号です。このルールは、ロードバランサーを配置したサブネットの <code>10.0.0.0/24</code>{' '}
            から80番ポートへの接続を許可します。本番環境のALBは2つ以上のサブネットに置くので、サブネットごとにルールを書くか、
            <code>cidr_ipv4</code> の代わりに <code>referenced_security_group_id</code>{' '}
            でロードバランサーのセキュリティグループを指定します。
          </p>
          <p>
            Terraformで新しく作ったセキュリティグループには、外への通信を許可するルールがありません。この例では省きましたが、DBやS3に接続するサーバーには{' '}
            <code>aws_vpc_security_group_egress_rule</code> も書きます。
          </p>
          <p>
            <code>aws_security_group.app.id</code>{' '}
            は、1つ目のリソースのIDを参照する書き方です。IDは、AWSがセキュリティグループを作ったときに決まります。参照しているので、Terraformは必ずセキュリティグループを先に作ります。ファイルに書いた順番は関係ありません。
          </p>
          <h3>planとapply</h3>
          <p>
            AWSのAPIの代わりをするMotoというプログラムに接続し、次のコマンドを順に実行しました。1回目の{' '}
            <code>terraform plan</code> の出力はルールの部分だけを載せています。
          </p>
          <Shell
            title="最初にサーバーを作る"
            lang="txt"
            code={[
              '$ terraform init',
              '$ terraform plan',
              tight(block(plans.first.lines, 'aws_vpc_security_group_ingress_rule.app_http')),
              plans.first.plan,
              '$ terraform apply',
              '$ terraform plan',
              plans.again.plan,
            ].join('\n')}
          />
          <p>
            <code>terraform init</code>{' '}
            はAWSのAPIを呼び出すプロバイダーという部品をダウンロードします。最初に1回だけ実行します。
            <code>terraform plan</code>{' '}
            はこれから何を変えるかを表示します。AWSの設定は変えません。先頭に <code>+</code>{' '}
            が付いたものを作成します。<code>(known after apply)</code> は、作成するまで決まらない値です。
          </p>
          <p>
            <code>terraform apply</code> はplanと同じ一覧を表示し、<code>yes</code>{' '}
            と入力すると実行します。もう一度planを実行すると、変更はありませんでした。
          </p>
          <p>
            手順書には行う作業を順に書きます。Terraformのファイルに書くのは作業が終わった後の状態です。Terraformは今の状態との違いを調べ、違う所だけを変えます。違いがなければ、何度実行しても何も変わりません。
          </p>
          <h3>app03の追加</h3>
          <p>app01とapp02は次のコードで作りました。</p>
          <CodeBlock title="app.tf（アプリのサーバー）" lang="tf" code={extractRegion(app, 'servers')} />
          <p>
            <code>locals</code> はファイルの中で使う値に名前を付けます。参照するときは、<code>local.app_servers</code>{' '}
            のように <code>local</code> と書きます。<code>for_each</code>{' '}
            は値ごとにリソースを1つずつ作る指定で、<code>each.key</code> には <code>app01</code> や{' '}
            <code>app02</code> が入ります。<code>toset</code>{' '}
            は配列を重複のない集合に変える関数です。<code>for_each</code>{' '}
            には配列をそのまま渡せないので、変換しています。
          </p>
          <p>
            1つ目のリソースはEC2のサーバーです。<code>ami</code> は元になるAMI、<code>instance_type</code>{' '}
            はサーバーの大きさ、<code>subnet_id</code> は配置するサブネットを指定します。
            <code>vpc_security_group_ids</code>{' '}
            には、先に書いたセキュリティグループを指定しています。<code>tags</code> の <code>Name</code>{' '}
            は管理画面に表示される名前です。
          </p>
          <p>
            2つ目のリソースは作ったサーバーをロードバランサーの転送先に登録します。
            <code>target_group_arn</code>{' '}
            には転送先のサーバーをまとめるターゲットグループを、<code>target_id</code>{' '}
            には登録するサーバーのIDを指定します。<code>aws_instance.app["app01"]</code>{' '}
            のように名前を指定すると、1台を参照できます。VPC、サブネット、ターゲットグループを作るコードは省略しています。
          </p>
          <p>
            app03を追加するために変えるのは <code>app_servers</code>{' '}
            の1行だけです。実習の最初の表示がそのときのplanです。サーバーと転送先への登録が両方とも表示されています。手作業ではサーバーを作った後の登録を忘れることがあります。
          </p>
          <h3>作り直さない変更と、作り直す変更</h3>
          <p>受付開始に備えて、サーバーを大きいものに変えるときのplanを見ます。</p>
          {show('サーバーを大きくする', () => setChange('resize'))}
          <p>
            <code>~</code>{' '}
            は今あるリソースの設定を変えることを表します。3台のIDは変わっていません。ただし、EC2のサーバーの大きさは、停止しないと変えられません。Terraformは3台を同時に停止し、大きさを変えてから起動しました。その間、動いているサーバーは0台です。本番なら、予約を受け付けられません。
            <code>~</code> が付いた変更でも、停止しないとは限りません。
          </p>
          {show('AMIを変える', () => setChange('ami'))}
          <p>
            <code>-/+</code>{' '}
            は今あるものを削除してから作り直すことを表します。EC2のサーバーは作った後で元のAMIを変えられないからです。planの出力では原因になった行に{' '}
            <code># forces replacement</code> と表示されます。
          </p>
          <CodeBlock
            title="terraform planの出力（app01の部分）"
            lang="txt"
            code={tight(
              block(plans.ami.lines, 'aws_instance.app["app01"]')
                .split('\n')
                .filter((l) => !/ ~ id /.test(l))
                .join('\n'),
            )}
          />
          <p>
            Terraformは第71章のように1台ずつ入れ替えません。3台を同時に削除してから作りました。止めずに入れ替えるなら、サーバーごとに別のAMIを指定できるようにして、1台分だけを変えてapplyします。転送先から外し、
            <code>/ready</code> を確認してから次へ進む順番は、第71章と同じです。
          </p>
          <p>
            先に新しいものを作り、その後で前のものを削除する <code>create_before_destroy</code>{' '}
            という設定もあります。この設定でも、Terraformは新しいサーバーで予約アプリが動いているかを確認しません。
          </p>
          <h3>コードの名前だけを変えた場合</h3>
          <p>
            コードを読みやすくするために、<code>aws_instance.app</code> を <code>aws_instance.web</code>{' '}
            に変えました。AWSの設定は1つも変えていません。
          </p>
          {show('名前を変える', () => setChange('rename'))}
          <p>
            planには <code>app</code> の3台の削除と、<code>web</code>{' '}
            の3台の作成が表示されました。Terraformは名前でコードと実物を対応させています。<code>app</code>{' '}
            という名前がコードから消えたので、対応するサーバーも不要になったと判断します。
          </p>
          <CodeBlock title="app.tfに追加するブロック" lang="tf" code={extractRegion(moved, 'moved')} />
          {show('movedブロックを追加する', () => setChange('moved'))}
          <p>
            <code>moved</code>{' '}
            で前の名前と新しい名前を対応させると、作成も削除も0件になりました。名前の整理だけの変更なら、planが3つとも0件になることを確認してからapplyします。
          </p>
          <h3>DBの作り直しを防ぐ</h3>
          <p>
            DBのディスクを暗号化するために、<code>storage_encrypted = true</code> を1行加えました。
          </p>
          {show('DBを暗号化する', () => setChange('encrypt'))}
          <p>
            RDSでは暗号化するかどうかを作った後に変えられません。このままapplyすると、今のDBを削除し、空のDBを作ります。今のデータを残して暗号化するには、RDSのブルー/グリーンデプロイなどを使います。今のDBの変更を反映し続ける新しいDBを暗号化して作っておき、接続先を切り替える方法です。
          </p>
          <p>DBのように、作り直すとデータを失うリソースには、削除を拒否する設定を加えておきます。</p>
          <CodeBlock
            title="db.tf（削除を防ぐ設定）"
            lang="tf"
            code={'resource "aws_db_instance" "main" {\n  # （ほかの設定は省略）\n  deletion_protection = true\n\n  lifecycle {\n    prevent_destroy = true\n  }\n}'}
          />
          <p>
            <code>prevent_destroy</code> があると、作り直しになるplanは次のエラーで終わります。
          </p>
          <CodeBlock
            title="terraform planの出力（一部）"
            lang="txt"
            code={plans.prevent.error!.replace(/\n\n +on [\s\S]*?\n\n/, '\n\n').replace(/ To avoid this error[\s\S]*/, '')}
          />
          <p>
            <code>prevent_destroy</code>{' '}
            はコードに書いた設定なので、リソースのブロックごと消した場合の削除は防げません。
            <code>deletion_protection</code> はRDSの設定で、管理画面からの削除も拒否します。両方を書きます。
          </p>
          <h3>planの読み方</h3>
          <p>レビューでは最後の行の件数を最初に読みます。変えたつもりの数と違えば、そこで止めます。</p>
          <Rows
            label="planの記号と、確認すること"
            columns={['記号', '意味', '確認すること']}
            rows={[
              ['-', '削除する', 'コードから消したつもりのないものが入っていないか'],
              ['-/+', '削除してから作り直す', 'データを失わないか。IDやアドレスが変わって困るものはないか'],
              ['~', '設定を変える', '停止を伴うか。プロバイダーの資料で調べる'],
              ['+', '作成する', '台数と名前。似たものがすでにないか'],
            ]}
          />
          <Shell
            title="確認したplanを保存し、そのまま実行する"
            code={'terraform plan -out=add-app03.tfplan\nterraform show add-app03.tfplan\nterraform apply add-app03.tfplan'}
          />
          <p>
            <code>-out</code>{' '}
            で保存したplanを <code>terraform apply</code>{' '}
            に渡すと、確認した変更だけを実行します。レビューの後に別の変更がコードに加わっても、含まれません。planのファイルには秘密情報が入ることがあるので、Gitには入れません。
          </p>
          <Decision
            label="DBの作り直しが1件"
            hint="通販サイトで、DBの設定を整理するプルリクエストのplanが「Plan: 1 to add, 2 to change, 1 to destroy.」でした。-/+ が付いているのは注文を保存しているDBです。削除する前にスナップショット（その時点のDB全体のコピー）を取る設定はあります。どうしますか。"
            options={[
              [
                'applyせず、作り直しの原因になった行を調べる',
                'planで # forces replacement と表示された行を探します。整理のつもりで変えた1行が原因なら、その行だけを元に戻し、残りの変更を適用できます。作り直しが必要な変更なら、データを移す手順を別に作ります。',
                true,
              ],
              [
                'スナップショットから戻せるので、夜間にapplyする',
                'データは戻せますが、新しいDBは空の状態で作られます。スナップショットから別のDBを作り、接続先を変えるまで、注文を受け付けられません。止める時間と手順を決めていないなら、始められません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>コードを変えていないのに、planに変更が出る</h2>
          <p>
            月曜の朝、誰もコードを変えていないのに、確認用の環境の <code>terraform plan</code>{' '}
            に変更が1件表示されました。アプリのサーバーへの接続を許可するルールです。接続元が、どこからでも接続できる{' '}
            <code>0.0.0.0/0</code>{' '}
            になっていて、Terraformはロードバランサーのサブネットの範囲に戻そうとしています。金曜の夜に、接続の問題を調べた担当者が、AWSの管理画面で変えたままにしていました。
          </p>
          <p>このように、直接変えたことで生じるコードと実物の違いを、ドリフトと呼びます。</p>
          <h3>stateに記録しているもの</h3>
          <p>
            コードに書いてあるのは <code>aws_instance.app</code>{' '}
            のような名前だけで、どのサーバーかを表すIDは書いてありません。Terraformは作成したときに、名前とIDの対応や設定の値を{' '}
            <code>terraform.tfstate</code> というファイルに保存します。このファイルに記録した状態をstateと呼びます。
          </p>
          <Shell
            title="stateに記録したリソースの一覧と、1台の内容（一部）"
            lang="txt"
            code={[
              '$ terraform state list',
              ...texts.state_list,
              `$ terraform state show 'aws_instance.app["app01"]'`,
              ...texts.state_show.map((l) => tight(l)),
            ].join('\n')}
          />
          <p>
            planはstateに記録したIDを使って今の設定をAWSに問い合わせ、コードと比べます。管理画面で変えた接続元もこの問い合わせで見つかりました。stateのファイルを失うと、どのサーバーを自分が作ったのかが分からなくなります。
          </p>
          {show('stateのファイルを失った場合', () => setDrift('state_lost'))}
          <p>
            app01〜app03は動いているのに、すべてを新しく作るplanになりました。applyすると、サーバーがもう3台できます。
          </p>
          <h3>planに表示されない変更</h3>
          <p>
            金曜の夜に変えたのは接続元だけではありませんでした。SSHの22番ポートへの接続を許可するルールも追加していました。
          </p>
          {show('管理画面でルールを追加した場合', () => setDrift('rule_added'))}
          <p>
            それでも、planの結果は「No changes」です。Terraformが調べるのはstateに記録したリソースだけだからです。追加されたルールはコードのどのリソースとも対応していません。
          </p>
          <Shell
            title="セキュリティグループのルールをすべて表示する"
            code={`aws ec2 describe-security-group-rules \\\n  --filters Name=group-id,Values=${sg} \\\n  --query "SecurityGroupRules[].[FromPort, CidrIpv4, Description]" --output table`}
          />
          <p>
            コードにないものを見つけるには、AWSの側の一覧を調べます。<code>--filters</code>{' '}
            は調べるセキュリティグループを、<code>--query</code> は表示する項目を選ぶ指定です。
          </p>
          <p>
            あわせて、管理画面からの変更を減らします。ふだん使うIAMロールは読み取りだけにし、変更できるロールは、緊急のときに理由を記録してから使います。誰がいつ変えたかはAWSのAPIの呼び出しを記録するCloudTrailで調べられます。
          </p>
          <h3>どちらに合わせるか</h3>
          <p>負荷を計測した日に、担当者が管理画面でapp02を大きいサーバーに変えていました。</p>
          {show('app02を直接大きくした場合', () => setDrift('resized'))}
          <p>
            このままapplyすると、app02を停止し、元の大きさに戻します。本番で同じことが起きると、変えた理由を知らない人が別の変更と一緒にapplyしたときに、受付中のサーバーが1台減ります。違いが見つかったら、先に理由を確認し、どちらかに合わせます。
          </p>
          <ul>
            <li>変更が不要になっていれば、applyして実物をコードに合わせる</li>
            <li>変更が今も必要なら、コードを直して実物に合わせ、planが「No changes」になることを確認する</li>
          </ul>
          <p>
            どちらにも合わせない値もあります。ECS（第75章）では、アクセスが増えるとタスクの数を自動で増やせます。デプロイするたびに、タスク定義も新しくなります。タスクが4つに増え、新しいバージョンをデプロイした後でplanを実行しました。
          </p>
          <CodeBlock title="terraform planの出力（変わる値。1行を途中で改行した）" lang="txt" code={outsideLines} />
          <p>
            このままapplyすると、アクセスの多い時間にタスクが2つ減り、アプリも前のバージョンに戻ります。ほかの仕組みが変える値は{' '}
            <code>ignore_changes</code> に書き、Terraformに変更させません。
          </p>
          <CodeBlock title="ecs.tf（一部）" lang="tf" code={extractRegion(ecs, 'service')} />
          <p>
            planは「No changes」になりました。ここに書いた値は、誰かが管理画面で変えたときもplanに表示されません。ほかの仕組みが変えると分かっている値だけを書きます。
          </p>
          <p>
            時間がたつほど、変えた理由は分からなくなります。第74章でフラグの期限を調べたときと同じように、
            <code>on: schedule</code> と書いたワークフローで毎朝planを実行し、早く気づけるようにします。
            <code>-detailed-exitcode</code>{' '}
            を付けると、終了コードが、変更なしなら0、失敗なら1、変更ありなら2になります。2のときに、チームへ通知します。
          </p>
          <h3>stateを共有する</h3>
          <p>
            stateが1人のPCにあると、ほかの人がplanを実行したとき、すべてを新しく作ろうとします。チームで使うなら、stateをS3に保存します。
          </p>
          <CodeBlock title="backend.tf" lang="tf" code={extractRegion(backend, 'backend')} />
          <p>
            <code>bucket</code> と <code>key</code> は保存先のバケットとファイルの名前、<code>region</code>{' '}
            はバケットのあるリージョンです。
          </p>
          <p>
            2人が同時にapplyすると、stateの内容と実物が合わなくなることがあります。Terraform 1.10で追加された <code>use_lockfile</code>{' '}
            を指定すると、実行している間は同じバケットにロックのファイルが置かれ、ほかの人が実行してもエラーで終わります。1人がapplyの確認の画面を開いたまま、別の人がplanを実行した結果です。
          </p>
          <CodeBlock title="2人目のterraform planの出力（一部）" lang="txt" code={lock.text} />
          <p>
            <code>Who</code> と <code>Created</code>{' '}
            を読むと、誰が、いつから実行しているかが分かります。時刻はUTCなので、日本時間では10時20分です。本人に確認し、終わるのを待ちます。PCの電源が切れるなどしてロックだけが残ったときは、
            <code>terraform force-unlock</code>{' '}
            にIDを指定して外します。まだ実行中の人がいるのに外すと、2人の変更が同時に進みます。
          </p>
          <p>
            バケットではバージョニングを有効にします。前の内容が残るので、stateを誤って消しても戻せます。
          </p>
          <h3>stateに残るパスワード</h3>
          <p>DBを作るコードではパスワードを変数で渡しました。</p>
          <CodeBlock title="db.tf" lang="tf" code={extractRegion(db, 'db')} />
          <p>
            <code>instance_class</code> はDBのサーバーの大きさ、<code>allocated_storage</code>{' '}
            はディスクの容量（GB）です。<code>final_snapshot_identifier</code>{' '}
            は、DBを削除する前に作るスナップショットの名前を指定します。
          </p>
          <p>
            <code>variable</code> で変数を宣言し、<code>var.db_password</code>{' '}
            で値を使います。<code>sensitive = true</code> を付けた変数の値は、planの出力では{' '}
            <code>(sensitive value)</code> と表示されます。ところが、stateには渡した値がそのまま入っていました。
          </p>
          <CodeBlock title="terraform.tfstate（DBの部分から3行）" lang="json" code={texts.state_plain.join('\n')} />
          <p>
            stateを読める人はDBのパスワードも読めます。stateはGitに入れず、バケットを読める人を限ります。Terraform 1.11からは値をstateに残さない書き方もあるので、新しく作るDBではこちらを使います。
          </p>
          <CodeBlock
            title="db.tf（変えた行）"
            lang="tf"
            code={onlyIn(extractRegion(writeOnly, 'db'), extractRegion(db, 'db'))}
          />
          <p>
            <code>ephemeral</code> は値をstateにもplanのファイルにも保存しない変数にする指定です。
            <code>password_wo</code> のように名前が <code>_wo</code>{' '}
            で終わる引数は、AWSに渡すだけで記録しません。このコードで作ったDBのstateでは、
            <code>password_wo</code> は <code>null</code>{' '}
            でした。値を記録しないので、パスワードを変えるときは <code>password_wo_version</code>{' '}
            の数を増やして、Terraformに知らせます。
          </p>
          <Decision
            label="障害の夜に追加した接続元"
            hint="病院の予約システムで、障害の夜に、DBのセキュリティグループの接続元を管理画面で1つ変え、調査用のサーバーから接続できるようにしました。翌週のplanに、その変更を元に戻すと表示されています。調査は終わったと聞いています。どうしますか。"
            options={[
              [
                '調査した人に確認し、この変更だけを先に元に戻す',
                '今も使っているなら、接続元と理由をコードに書いて残します。使っていないなら、この1件だけのplanであることを確認してapplyします。ほかの変更と分けておくと、問題が起きたときに原因を絞れます。',
                true,
              ],
              [
                'ほかの変更と一緒に、そのままapplyする',
                '不要になった接続は拒否されます。調査用のサーバーから定期的に集計を実行するようになっていれば、applyした日から失敗します。ほかの変更も同時に反映されるので、原因を絞るのにも時間がかかります。今も使っていないかを、先に調査した人に確認します。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>planが「変更なし」でも、サーバーの中の設定は違う</h2>
          <p>
            app03への名簿のアップロードはまだ413のままです。app03をTerraformのコードに書いても、この問題は直りません。Terraformが管理するのは、サーバーの大きさやネットワークのように、AWSのAPIで設定するものです。
            <code>terraform plan</code>{' '}
            の結果が「No changes」でも、サーバーの中のファイルは調べていません。Nginxの設定は別の方法でそろえます。
          </p>
          <h3>最初の起動のときに設定する</h3>
          <p>
            EC2ではサーバーを作るときに、ユーザーデータというテキストを渡せます。Terraformでは <code>aws_instance</code> の{' '}
            <code>user_data</code>{' '}
            に指定します。Ubuntuなどが公開しているAMI（サーバーを作る元になるもの）には、cloud-initというプログラムが入っています。cloud-initは、サーバーが最初に起動したときにユーザーデータを読み、パッケージのインストールやファイルの作成を行います。
          </p>
          <CodeBlock
            title="user_data.yaml（一部）"
            lang="yml"
            code={`#cloud-config\n${extractRegion(userData, 'web')}`}
          />
          <p>
            <code>packages</code> はインストールするパッケージ、<code>write_files</code> は作るファイル、
            <code>runcmd</code>{' '}
            は最後に実行するコマンドです。サーバーを追加しても、同じ設定で始められます。
          </p>
          <p>
            ただし、これらが実行されるのは、そのサーバーの最初の起動のときだけです。ユーザーデータを変えてapplyすると、Terraformはサーバーを停止してから起動しますが、動いているapp01〜app03のファイルは変わりません。
          </p>
          <h3>何度でも実行できるスクリプト</h3>
          <p>
            動いているサーバーにはリポジトリの設定ファイルを配布します。app01〜app03に順に接続し、内容が違うサーバーだけを直すスクリプトを書きました。
          </p>
          <CodeBlock title="nginx/apply.rb（一部）" lang="rb" code={extractRegion(applyRb, 'apply')} />
          <p>
            <code>server.read</code>{' '}
            はサーバーにある設定ファイルを読み、リポジトリのファイルと同じなら <code>ok</code>{' '}
            と表示して次のサーバーへ進みます。違えば書き換え、<code>server.valid?</code> の中で <code>nginx -t</code>{' '}
            を実行し、成功したらリロードします。失敗したら元の内容に戻し、残りのサーバーには進みません。
          </p>
          <p>
            1回目の実行では3台とも <code>changed</code>{' '}
            になりました。app01とapp02も、直接書き換えた内容がリポジトリのファイルと違っていたからです。実行した後は、2MBの名簿がどのサーバーでも成功します。12MBの名簿は上限を超えているので、413のままです。
          </p>
          {show('もう一度実行する', () => setScene('second_time'))}
          <p>
            2回目は3台とも <code>ok</code>{' '}
            で、何も変えていません。何度実行しても結果が同じになる性質を冪等性と呼びました（第57章）。冪等なら、前にどこまで実行したかを調べずに、いつでも最初から実行できます。
          </p>
          {show('app02を直接変えた後に実行する', () => setScene('direct_edit'))}
          <p>
            誰かがapp02の上限を直接100MBに変えていました。スクリプトはapp02だけをリポジトリの内容に戻します。直接変えた設定は次の実行で消えるので、必要な変更はリポジトリに書きます。
          </p>
          {show('書き間違えた設定を配布する', () => setScene('typo'))}
          <p>
            <code>client_max_body_size 10m</code> の後の <code>;</code>{' '}
            を書き忘れたファイルを配布しました。app01の確認で失敗し、前の設定のまま動いています。app02とapp03には配布していません。
          </p>
          <h3>Ansibleで書く場合</h3>
          <p>
            Ansibleはサーバーの中の設定をYAMLで書き、SSHで接続して適用するツールです。内容が違うときだけ変える処理と、確認してから置き換える処理が、最初から用意されています。
          </p>
          <CodeBlock
            title="app.yml（設定例。この章では実行していません）"
            lang="yml"
            code={`- name: app01〜app03のNginx
  hosts: app
  become: true
  serial: 1
  tasks:
    - name: 設定ファイルを配布する
      ansible.builtin.copy:
        src: nginx/nginx.conf
        dest: /etc/nginx/nginx.conf
        validate: nginx -t -c %s
      notify: Nginxをリロードする
  handlers:
    - name: Nginxをリロードする
      ansible.builtin.service:
        name: nginx
        state: reloaded`}
          />
          <p>
            <code>hosts</code> は対象のサーバーのグループです。<code>app</code>{' '}
            に入るサーバーの名前はインベントリという別のファイルに書きます。<code>become</code>{' '}
            はrootの権限で実行する指定、<code>serial: 1</code> は1台ずつ進める指定です。<code>tasks</code>{' '}
            に書いた処理を上から順に実行します。<code>validate</code>{' '}
            のコマンドが成功したときだけファイルを置き換え、<code>%s</code>{' '}
            には置き換える前の一時ファイルの場所が入ります。<code>notify</code>{' '}
            は、ファイルが変わったときだけ、<code>handlers</code> に書いた処理を実行する指定です。
          </p>
          <p>
            <code>nginx -t -c</code>{' '}
            にはNginxの設定の全体が入ったファイルを渡します。<code>events.conf</code>{' '}
            だけでは確認できないので、この例ではその内容も含めて <code>nginx.conf</code> の1つにまとめました。
          </p>
          <p>
            <code>ansible-playbook app.yml --check --diff</code>{' '}
            で実行すると、サーバーを変えずに、変わる行を表示します。Terraformのplanと同じように、レビューで確認できます。
          </p>
          <p>
            管理するファイルが数個なら、スクリプトでも足ります。パッケージ、ユーザー、systemdの設定まで広げるなら、Ansibleのほうが書く量を減らせます。
          </p>
          <h3>動いているサーバーを変えない方法</h3>
          <p>
            動いているサーバーの設定は変えず、新しい設定で作ったサーバーと入れ替える方法もあります。設定を済ませたAMIを作っておき、そこからサーバーを起動します。コンテナを新しいイメージから起動して入れ替える第75章の方法と同じです。サーバーごとの違いは残りませんが、設定を1行変えるだけでも、AMIの作成とサーバーの入れ替えが必要です。この2つを自動化してから選びます。
          </p>
          <h3>変更する場所を1つに決める</h3>
          <p>
            同じ設定を2つのツールで管理すると、後から実行したほうの内容になります。設定ごとに、変更する場所を1つに決めます。
          </p>
          <Rows
            label="予約アプリの設定と、変更する場所"
            columns={['設定', '変更する場所', '反映する方法']}
            rows={[
              ['サーバーの大きさ、セキュリティグループ、DB', 'Terraformのコード', 'planを確認してapply'],
              ['Nginx、systemd、OSのパッケージ', 'リポジトリの設定ファイル', '1台ずつ配布'],
              ['サーバーに接続できる人、sudoの許可（次の節）', 'リポジトリの設定ファイル', '1台ずつ配布'],
              ['パスワード、APIキー（この章の後半）', 'AWSのSecrets Manager', '1台ずつ停止して起動'],
              ['Rubyのコード、gem', 'アプリのリポジトリ', 'Capistranoでデプロイ'],
            ]}
          />
          <p>
            障害の対応でサーバーを直接変えることはあります。その場合は変えた内容をその日のうちにリポジトリへ書き、スクリプトを実行して3台が{' '}
            <code>ok</code> になることを確認します。
          </p>
          <Decision
            label="applyしたのに、設定が変わらない"
            hint="社内の申請システムで、ユーザーデータに書いたNginxのタイムアウトを60秒から120秒に変え、applyしました。Terraformは成功しましたが、申請の画面は60秒でエラーになります。最初に何を確認しますか。"
            options={[
              [
                'サーバーで nginx -T を実行し、今の値を調べる',
                '60秒のままなら、ユーザーデータが実行されていません。最初の起動のときだけ実行されるものだからです。今のサーバーには設定ファイルを配布し、ユーザーデータは、次に作るサーバーのために残します。',
                true,
              ],
              [
                'もう一度applyする',
                'stateには新しいユーザーデータが記録されているので、planは「No changes」になり、何も実行しません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>チームを離れた人の鍵でまだ接続できた</h2>
          <p>
            Nginxの設定は3台でそろいました。その翌日、先月チームに加わった松本さんから、app03だけに接続できないと連絡がありました。
          </p>
          <Shell
            title="松本さんのパソコンのターミナル"
            code={`$ ssh deploy@app03\n${accessData.scenes.now_app03.people.matsumoto.lines[0]}`}
          />
          <p>
            第20章では自分の公開鍵を管理者に渡し、<code>web01</code> の <code>deploy</code>{' '}
            に登録してもらいました。登録先は <code>deploy</code> のホームディレクトリにある{' '}
            <code>.ssh/authorized_keys</code>{' '}
            です。1行に1つずつ公開鍵を書いたファイルで、組になる秘密鍵を持つ人がSSHで接続できます。
          </p>
          <p>
            app03の一覧には松本さんの行がありませんでした。手順書に載っていたのが、松本さんが加わる前の一覧だったからです。反対に、半年前にチームを離れた石井さんの行は残っていました。石井さんの鍵では今も接続できます。
          </p>
          {show('app01の一覧で試す', () => setList('now_app01'))}
          <p>
            app01とapp02には松本さんの行を足してありましたが、石井さんの行も残っていました。登録を忘れると本人が困るので、すぐに分かります。消し忘れても困る人はいないので、調べるまで気づきません。
          </p>
          <h3>公開鍵の一覧をリポジトリに置く</h3>
          <p>
            接続できる人の一覧を、リポジトリの <code>ssh/deploy_keys</code>{' '}
            に書くことにしました。誰を足して誰を消したかは、プルリクエストで確認できます。
          </p>
          <CodeBlock
            title="ssh/deploy_keys（公開鍵は途中を省略）"
            lang="txt"
            code={Object.keys(accessData.keys)
              .map((name) => `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5… ${name}`)
              .join('\n')}
          />
          <p>
            行の最後の名前は誰の鍵かを見分けるためのコメントです。このファイルを前の節のスクリプトと同じように1台ずつ配布し、
            <code>authorized_keys</code>{' '}
            と置き換えます。行を足すだけの処理にすると、一覧から消した人の行がサーバーに残るからです。
          </p>
          {show('リポジトリの一覧を配布する', () => setList('applied'))}
          <p>
            松本さんは接続できるようになり、石井さんの鍵は拒否されました。ただし、鍵を確認するのは接続を始めるときだけです。一覧を配布する前から石井さんの鍵で接続していたターミナルでは、その後もコマンドを実行できました。今ある接続は{' '}
            <code>ss -tn 'sport = :22'</code> で調べます。残っていたら、管理者が <code>sudo ss -tnp 'sport = :22'</code>{' '}
            で接続ごとのPIDを表示し、<code>kill</code> で切断します。
          </p>
          <p>新しく作るサーバーには前の節のユーザーデータで同じ一覧を渡します。</p>
          <CodeBlock title="user_data.yaml（続き）" lang="yml" code={extractRegion(userData, 'users')} />
          <p>
            <code>users</code> に書いたユーザーと公開鍵は、最初の起動のときに登録されます。<code>default</code>{' '}
            は、cloud-initがOSごとに決めている管理用のユーザーも作る指定です。Ubuntuでは <code>ubuntu</code>{' '}
            がそのユーザーで、パスワードなしの <code>sudo</code>{' '}
            ですべてのコマンドを実行できます。こちらに登録する人は <code>deploy</code> よりも少なくします。
          </p>
          <h3>正しい一覧を配布しても接続できない場合</h3>
          <p>
            配布するスクリプトはrootで動きます。作ったファイルの所有者を <code>deploy</code>{' '}
            に変えずに配布すると、次の結果になりました。
          </p>
          {show('所有者をrootのままにした場合', () => setList('root_owner'))}
          <p>
            一覧の内容は同じなのに、どの鍵でも接続できません。接続する側に表示されるのは、登録していない鍵と同じ{' '}
            <code>Permission denied (publickey).</code>{' '}
            です。理由は、SSHの接続を受け付けるプログラムのsshdがログに書いています。管理者がサーバーで{' '}
            <code>sudo journalctl -u ssh</code> を実行すると読めます。
          </p>
          <CodeBlock
            title="sshdのログ"
            lang="txt"
            code={[
              accessData.scenes.root_owner.log[0].replace("': ", "':\n  "),
              accessData.scenes.all_writable.log[0],
            ].join('\n')}
          />
          <p>
            最初のログは <code>deploy</code>{' '}
            の権限では一覧を読めなかったという意味です。次は、所有者は正しいまま権限を <code>666</code>{' '}
            にしたときのログです。誰でも書き込めるファイルには、ほかの人が自分の鍵を足せます。sshdはそのような一覧を使いません。配布するときは、所有者を{' '}
            <code>deploy</code>、権限を <code>600</code> にします。
          </p>
          <p>
            全員が接続できなくなると、直すためにサーバーへ接続することもできません。app03だけに配布し、今の接続を開いたまま、別のターミナルから接続し直します。成功したら残りのサーバーへ進みます。
          </p>
          <h3>sudoで実行できるコマンドを限る</h3>
          <p>
            <code>deploy</code> で接続できる人はアプリのファイルを変更できます。サーバー全体まで変更できるかは{' '}
            <code>sudo</code>{' '}
            の設定で決まります。第23章でPumaをパスワードなしで操作できたのは、管理者が許可していたからです。app01〜app03の{' '}
            <code>deploy</code> にはPumaの再起動だけを許可します。
          </p>
          <CodeBlock title="/etc/sudoers.d/deploy" lang="txt" code={sudoers.trim()} />
          <p>
            左から順に、許可するユーザー、対象のホスト名、コマンドを実行するときのユーザーです。ホスト名の <code>ALL</code>{' '}
            はどのサーバーでも有効にする指定です。<code>NOPASSWD:</code>{' '}
            の後に、パスワードなしで実行できるコマンドを引数まで書きます。<code>deploy</code>{' '}
            で試した結果は次のとおりです。
          </p>
          <Shell
            title="app03のターミナル"
            code={[
              '$ sudo -n -l',
              '（中略）',
              ...accessData.sudo.one.list.lines.slice(-2),
              '$ sudo -n systemctl restart puma.service',
              '$ sudo -n systemctl stop nginx.service',
              ...accessData.sudo.one.stop.lines,
            ].join('\n')}
          />
          <p>
            <code>-l</code> は許可されたコマンドの一覧を表示し、<code>-n</code>{' '}
            はパスワードを尋ねずに終わる指定です。<code>deploy</code>{' '}
            にはパスワードを設定していないので、一覧にないコマンドは実行できません。
          </p>
          <p>
            作業が増えるたびに行を足すのが面倒でも、<code>NOPASSWD: ALL</code> にはしません。<code>deploy</code>{' '}
            の秘密鍵が1つ漏れただけで、サーバーのすべてを変更されるからです。次のコマンドを許可したときも、
            <code>ALL</code> と同じことができます。
          </p>
          <ul>
            <li>
              エディターや <code>less</code> のように、中から別のコマンドを実行できるもの
            </li>
            <li>
              <code>current/bin/</code> のファイルのように、<code>deploy</code> が内容を書き換えられるもの
            </li>
          </ul>
          <p>
            設定を書き間違えると、許可していたコマンドも使えなくなります。<code>visudo</code>{' '}
            はsudoの設定を編集するコマンドで、<code>-cf</code>{' '}
            を付けると、編集せずに指定したファイルの書き方だけを調べます。<code>NOPASSWD</code> の後の <code>:</code>{' '}
            を書き忘れたファイルを、配布する前に調べました。
          </p>
          <CodeBlock
            title="visudo -cf deploy_sudo の出力"
            lang="txt"
            code={accessData.check.typo.lines.join('\n').replaceAll('deploy_sudo_typo', 'deploy_sudo')}
          />
          <p>
            <code>nginx -t</code>{' '}
            と同じように、確認に成功したときだけ置き換えます。このファイルをそのまま配布すると、間違えた行だけが無視され、Pumaを再起動できなくなりました。1.9.3より前のsudoでは1行を間違えただけで、すべてのユーザーが{' '}
            <code>sudo</code> を使えなくなります。
          </p>
          <h3>誰の鍵で接続したかを調べる</h3>
          <p>
            全員が同じ <code>deploy</code>{' '}
            で接続しても、誰が接続したかは後から調べられます。sshdは接続を受け付けるたびに、使われた鍵のフィンガープリント（第20章）をログに書くからです。
          </p>
          <CodeBlock
            title="sshdのログ"
            lang="txt"
            code={accessData.scenes.applied.log[0].replace(' SHA256', '\n  SHA256')}
          />
          <CodeBlock
            title="ssh-keygen -lf ssh/deploy_keys の出力"
            lang="txt"
            code={accessData.fingerprints.join('\n')}
          />
          <p>
            接続元の <code>10.0.0.25</code>{' '}
            は踏み台サーバーのアドレスです。プライベートサブネットのサーバーに接続するとき、全員がここを経由するので、アドレスでは誰かが分かりません。フィンガープリントを比べると、加藤さんの鍵だと分かります。1つの鍵を2人で使うと見分けられないので、鍵は1人ずつ作ります。
          </p>
          <h3>鍵を配布しない方法</h3>
          <p>
            第73章で使ったSession
            Managerなら、SSHの鍵がなくてもサーバーのシェルを開けます。開ける人はIAMの権限で決まります。チームを離れた人の権限を1か所で消せば、どのサーバーにも接続できません。踏み台サーバーも、受信を許可するポートも不要です。
          </p>
          <p>使うには、サーバーごとに次の3つを準備します。接続先の一覧にサーバーが表示されないときは、この3つを確認します。</p>
          <ul>
            <li>
              SSM Agentというプログラムを動かす。UbuntuやAmazon LinuxのAMIには、最初から入っているものが多い
            </li>
            <li>
              サーバーのIAMロールに、AWSが用意した <code>AmazonSSMManagedInstanceCore</code> というポリシーを付ける
            </li>
            <li>
              サーバーからAWSのSystems
              ManagerにHTTPSで接続できるようにする。プライベートサブネットのサーバーは、第61章のNATゲートウェイを経由する
            </li>
          </ul>
          <p>
            この権限がある人のAWSのパスワードを盗まれると、サーバーも操作されます。パスワードだけでは入れないように、AWSのログインには多要素認証（第13章）を必須にします。
          </p>
          <p>
            誰がいつシェルを開いたかはCloudTrailで調べられます。シェルで実行したコマンドと出力は、保存先にCloudWatch
            LogsかS3を指定したときだけ残ります。指定する前の操作は後から調べられないので、使い始める前に設定します。デフォルトの設定では、接続した人は全員が{' '}
            <code>ssm-user</code> というユーザーになり、<code>sudo</code>{' '}
            ですべてのコマンドを実行できます。ログを読むだけの人もいるなら、人ごとに別のユーザーで接続するRun Asという設定を使います。
          </p>
          <p>
            CapistranoはSSHで接続するので、Session
            Managerを経由しても鍵が必要です。SSHで接続した先のコマンドは、保存先を指定していても残りません。人が調査するときはSession
            Managerのシェルを使い、<code>authorized_keys</code>{' '}
            にはデプロイ用の鍵だけを残します。こうすれば、人が加わっても離れても、一覧を変えずに済みます。
          </p>
          <p>
            踏み台サーバーを消すのは、全員の作業とCapistranoのデプロイを、Session
            Managerの経由に切り替えた後です。SSM
            Agentが止まったサーバーには、この方法でも接続できません。そのサーバーを作り直すのか、ネットワークを使わずにログインできるEC2のシリアルコンソールで調べるのかを決め、踏み台サーバーがあるうちに1回試しておきます。シリアルコンソールはAWSアカウントの設定で有効にするまで使えません。ログインにはパスワードを設定したユーザーも必要です。
          </p>
          <Decision
            label="毎朝6時に使われている、離れた人の鍵"
            hint="物流会社の配車アプリで、3台のサーバーに、去年チームを離れた人の公開鍵が残っていました。この1週間のログを調べると、その鍵で毎朝6時に1回だけ接続があります。接続元は社内の集計用のサーバーです。どうしますか。"
            options={[
              [
                '集計専用の鍵を登録し、翌朝の集計を確認してから消す',
                '集計を止めずに消せます。新しい鍵の行は restrict,command="…" で始め、実行できるコマンドを集計の1つに限ります。それまでは離れた人の鍵でも接続できるので、消す日を決めておきます。',
                true,
              ],
              [
                '見つけた今日のうちに、3台から消す',
                '接続できる人はすぐに減りますが、翌朝の集計が失敗します。ログに見覚えのない接続元や、毎朝6時のほかの接続があれば、集計が止まっても先に消します。',
                false,
              ],
            ]}
          />
        </>
        <Secrets show={show} select={setMoment} />
        <>
          <h2>何からコードにするかを決める</h2>
          <p>
            Terraformのコードは確認用に新しく作った環境で試しました。本番のAWSの設定は、前のシステムを動かしていたころから管理画面で作ってきたものです。すべてをコードにすると、終わるまでに1か月かかります。半年間の変更の記録から、対象ごとに、変えた回数と取り込みにかかる日数を並べました。
          </p>
          <p>
            実習で最初に選んであるのは、変更が多いセキュリティグループだけです。ほかの対象を加え、コードに残る変更と、かかる日数を比べてください。
          </p>
          <h3>変更が多いものから始める</h3>
          <p>手作業の抜けは、変更の回数が多いものほど起こりやすくなります。</p>
          {show('変更の多い順に3つ選ぶ', () => setPicked(['rules', 'nginx', 'servers']))}
          <p>
            3つを取り込むと、半年間の変更36回のうち29回が、コードの変更として残るようになります。かかるのは9日です。残りの4つを加えても、増えるのは7回で、日数は21日になります。
          </p>
          <p>
            変更が少なくても、間違えたときの影響が大きいものは早めに取り込みます。DBは半年に1回しか変えていませんが、作り直すとデータを失います。<code>prevent_destroy</code>{' '}
            を付けて取り込み、変更する前にplanを読めるようにします。
          </p>
          <h3>手作業で作ったものを取り込む</h3>
          <p>
            今あるリソースは作り直さずにstateへ加えられます。DBに設定しているセキュリティグループを取り込むために、次のコードを書きました。
          </p>
          <CodeBlock
            title="import.tf"
            lang="tf"
            code={importing.replace(/^#(end)?region.*\n/gm, '').replace('SG_ID', sg).trim()}
          />
          <p>
            <code>import</code> ブロックの <code>to</code> は取り込んだ後の名前、<code>id</code>{' '}
            は管理画面で調べたIDです。<code>resource</code>{' '}
            の内容は、担当者が覚えている範囲で書きました。planの結果は次のとおりです。
          </p>
          <CodeBlock
            title="terraform planの出力（一部）"
            lang="txt"
            code={tight(plans.import_guess.lines.filter((l) => !/ ~ id /.test(l)).join('\n'))}
          />
          <p>
            取り込むだけのつもりが、作り直しになりました。セキュリティグループの説明文が実物と違い、説明文は作った後に変えられないからです。このままapplyすると、DBに設定しているセキュリティグループを削除しようとします。コードの説明文を実物と同じ内容に直すと、planは次のように変わりました。
          </p>
          <CodeBlock title="説明文を直した後のplanの最後の行" lang="txt" code={plans.import_same.plan} />
          <p>
            取り込むときは、コードを実物に合わせます。直したい設定があっても、このときには変えません。追加、変更、削除がどれも0件のplanで取り込みを終え、直すのは次のプルリクエストにします。
          </p>
          <p>
            <code>terraform plan -generate-config-out=generated.tf</code>{' '}
            を使うと、実物の設定からコードを生成できます。このセキュリティグループで試すと、IDのようにAWSが決める値まで書き出され、planはエラーで終わりました。生成されたコードは下書きとして使い、不要な行を消してからレビューに出します。
          </p>
          <h3>applyを実行する場所</h3>
          <p>
            コードにした後も、各自のPCからapplyすると、レビューしていない変更が反映されることがあります。プルリクエストではplanだけを実行して結果をコメントに載せ、
            <code>main</code> にマージした後に、第73章の承認を経てapplyします。
          </p>
          <p>
            applyするロールはサーバーもDBも削除できます。planを実行するロールとは分け、<code>main</code>{' '}
            のワークフローからだけ使えるようにします。<code>.terraform.lock.hcl</code>{' '}
            には使ったプロバイダーのバージョンが記録されます。Gitに入れておくと、担当者とCIで同じバージョンを使えます。
          </p>
          <h3>コードにしない選択</h3>
          <p>
            コードにした後は、プロバイダーの更新、毎朝のplan、違いが出たときの調査が続きます。次のどちらかに当てはまるなら、手順書と設定ファイルの保存だけでも足ります。
          </p>
          <ul>
            <li>サーバーが1台で、この1年に設定を変えていない</li>
            <li>あと数か月で、使うのをやめることが決まっている</li>
          </ul>
          <p>
            反対に、同じ構成をもう1組作る予定があるなら、先にコードにします。ステージングと本番を同じコードから作り、大きさと台数だけを変数で変えます。
          </p>
          <p>
            このとき、stateは環境ごとに分けて保存します。同じstateを使うと、ステージング用の値でapplyしたときに本番のサーバーが変わるからです。
            <code>terraform init</code> の <code>-backend-config</code> で、環境ごとに違う <code>key</code> を渡します。
          </p>
          <Decision
            label="1台で動く、社内の備品管理アプリ"
            hint="社員40人が使う備品管理アプリをEC2の1台で動かしています。設定を最後に変えたのは2年前です。作った担当者は異動し、手順書はありません。この構成をTerraformのコードにしますか。"
            options={[
              [
                '設定の一覧とバックアップを残し、復旧の手順書を作る',
                '2年間変えていないので、コードにしても使う機会はほとんどありません。パッケージの一覧、設定ファイル、DBのバックアップを保存し、別のサーバーで一度復旧できるかを試します。次に大きな変更をするときに、コードにするかをもう一度決めます。',
                true,
              ],
              [
                'コードにする',
                '故障したときに同じものを作れます。ただし、取り込んだ後もプロバイダーの更新とplanの確認を続ける人が必要です。作った担当者は異動し、続ける人が決まっていません。2年間変えていない設定のために続ける作業としては、手間が大きすぎます。',
                false,
              ],
            ]}
          />
          <p>
            この部では、デプロイの検査、公開する相手の切り替え、アプリを動かす環境、サーバーの構成をコードで管理し、同じ失敗を減らす方法を学びました。ただし、同じサーバーを何台でも作れるようになっても、7月10日の受付開始に何台必要かは分かりません。必要な台数と速さは計測して決めます。
          </p>
          <p>
            どこまでのエラーを許すかもまだ決めていません。第72章では、誤ったメールが1通届いた時点でロールバックしました。では、完了画面のエラーが500件に1件なら、ロールバックすべきでしょうか。その場で話し合うと、人によって答えが変わります。第71章では「エラーは1,000件に1件まで」を仮の目標にしました。次の第77章ではこの数字をユーザーの視点で決めます。
          </p>
        </>
      </Reading>
    </>
  )
}
