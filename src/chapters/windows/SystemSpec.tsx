import type { ReactNode } from 'react'
import { Hint } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { contrast, passes, speeds, systemData, timingRows, waited, type LookView, type Timing } from '../../labs/windows/systemSpec'
import { splitPatch } from '../../labs/windows/trial'
import helper from '../../../examples/system_spec/project/spec/rails_helper.rb?raw'
import signIn from '../../../examples/system_spec/project/spec/support/sign_in.rb?raw'
import nowSpec from '../../../examples/system_spec/project/spec/system/booking_now_spec.rb?raw'
import textSpec from '../../../examples/system_spec/project/spec/system/booking_text_spec.rb?raw'
import params from '../../../examples/system_spec/changes/params.diff?raw'
import script from '../../../examples/system_spec/changes/script.diff?raw'
import design from '../../../examples/accessibility/design.diff?raw'
import fix from '../../../examples/accessibility/fix.diff?raw'
import pageSpec from '../../../examples/accessibility/event_page_spec.rb?raw'

/** 変更した行だけを、ファイルの名前を付けて並べる。 */
const changed = (patch: string) =>
  splitPatch(patch)
    .map((p) => [p.file, ...p.lines.filter((l) => /^[-+]/.test(l))].join('\n'))
    .join('\n\n')
/** ボタンを押した後の3行。前の空行は含めない。 */
const waiting = extractRegion(textSpec, 'spec').split('\n').slice(6, 10).join('\n')
const { apps, request_milliseconds: request, system_milliseconds: system } = systemData

/** 第52章の5つ目の節。申し込みの画面をブラウザで操作してテストする。 */
export function SystemSpec({ show, select }: { show: (label: string, action?: () => void) => ReactNode; select: (t: Timing) => void }) {
  const go = (label: string, way: Timing['way'], speed: Timing['speed']) => show(label, () => select({ way, speed }))
  return (
    <>
      <h2>申し込むボタンを押しても、何も起きない</h2>
      <p>
        申し込みフォームのパラメータを、主催者の画面と同じ <code>reservation[name]</code>{' '}
        の形に変えました。フォーム、コントローラー、リクエストスペックを直し、CIではすべてのテストが成功しています。ところが公開した後、「申し込むを押しても何も起きない」という問い合わせが続きました。Railsのログに、申し込みのリクエストは1件も残っていません。
      </p>
      <CodeBlock title="申し込みのパラメータの変更（変更した行）" lang="txt" code={changed(params)} />
      <p>
        直し忘れていたのは、第50章で書いた <code>entry.js</code> です。このJavaScriptは <code>form.elements.name</code>{' '}
        で名前の入力欄を探します。入力欄の <code>name</code> 属性が <code>reservation[name]</code>{' '}
        に変わったので見つからず、リクエストを送る前に例外が発生していました。リクエストスペックはコントローラーに直接リクエストを送り、ページのJavaScriptは実行しません。そのため、この間違いがあっても成功します。
      </p>
      <p>
        ブラウザで画面を開き、参加者と同じ操作をするテストなら、ボタンが反応しないことに気づけます。第18章で紹介したシステムスペックです。
      </p>
      <h3>画面の操作をRubyで書く</h3>
      <p>
        標準の構成で作ったRailsアプリのGemfileには、<code>capybara</code> と <code>selenium-webdriver</code>{' '}
        が入っています。Capybaraは画面の操作と確認をRubyで書くためのgemで、その操作を <code>selenium-webdriver</code>{' '}
        がブラウザに伝えます。第2章のように <code>--minimal</code> を付けて作ったアプリや、RSpecを使うために{' '}
        <code>--skip-test</code> を付けて作ったアプリでは、Gemfileの <code>group :test</code> に2つを追加します。
      </p>
      <CodeBlock title="spec/rails_helper.rb（一部）" lang="rb" code={extractRegion(helper, 'driver')} />
      <p>
        <code>driven_by</code> にはテストで使うブラウザを指定します。<code>headless_chrome</code>{' '}
        はウィンドウを表示せずに動くChromeなので、画面のないCIのサーバーでも使えます。
      </p>
      <p>
        <code>rails new</code>{' '}
        が作るテスト環境の設定では、CSRFトークンの確認が無効になっています。無効なままでは、JavaScriptがトークンを送り忘れてもテストは成功します。第50章で最初に書いた、トークンを送らないコードで試すと、有効にしたときだけ失敗しました。そこで、システムスペックを実行する間だけ有効にします。
      </p>
      <CodeBlock title="spec/system/booking_spec.rb" lang="rb" code={extractRegion(nowSpec, 'spec')} />
      <p>
        <code>visit</code> はページを開くメソッドです。<code>fill_in</code>{' '}
        はラベルの文字から入力欄を探して入力し、<code>click_button</code>{' '}
        はボタンを押します。第10章のように入力欄にラベルを付けておくと、画面に見えている文字でテストを書けます。
        <code>sign_in</code> はログイン画面を操作するメソッドで、別のファイルに定義しました。
      </p>
      <CodeBlock title="spec/support/sign_in.rb" lang="rb" code={extractRegion(signIn, 'sign_in')} />
      <Hint>
        既存のアプリに <code>driven_by :rack_test</code>{' '}
        と書かれていたら、ブラウザを起動せず、受け取ったHTMLだけを調べる設定です。短い時間で終わりますが、JavaScriptは実行されません。
      </Hint>
      <h3>ボタンを押した直後は、保存が終わっていないことがある</h3>
      <p>フォームを変更する前の、正しく申し込めるアプリで、このテストを10回実行しました。</p>
      {go('ボタンを押して、すぐに予約を確認する', 'now', 'fast')}
      <p>
        成功したのは{passes({ way: 'now', speed: 'fast' })}回です。失敗した回は、保存したはずの予約が見つからず、空の配列が返りました。
        <code>click_button</code>{' '}
        はボタンを押すだけで、その後の処理が終わるのを待ちません。JavaScriptがリクエストを送り、Railsが予約を保存する間に、テストは次の行へ進みます。どちらが先になるかは数ミリ秒の差で決まるので、同じコードでも結果が変わります。前の節までに調べた4件とは別の原因で起きる、flaky
        testです。
      </p>
      <p>
        そこで、ボタンを押す行の次に <code>sleep 1</code> と書き、1秒待ってから確認することにしました。
      </p>
      {go('1秒待ってから確認する', 'sleep', 'fast')}
      <p>
        10回とも成功しました。ただし、保存が終わっていても毎回1秒待ちます。CIのサーバーではほかの処理も同時に動くので、申し込みの処理に時間がかかることもあります。処理を始める前に、サーバーを0.5〜1.5秒待たせてみます。
      </p>
      {go('混んでいるサーバーで、1秒待ってから確認する', 'sleep', 'busy')}
      <p>
        成功したのは{passes({ way: 'sleep', speed: 'busy' })}
        回だけです。待つ時間を延ばすと失敗は減りますが、処理がすぐに終わる回まで遅くなります。
      </p>
      <h3>画面に表示されるまで待つ</h3>
      <p>待つ時間を固定せず、申し込みの結果が画面に表示されるのを待ちます。</p>
      <CodeBlock title="spec/system/booking_spec.rb（ボタンを押した後）" lang="rb" code={waiting} />
      {go('同じサーバーで、画面の文字を待つ', 'text', 'busy')}
      <p>
        <code>have_text</code>{' '}
        は、画面にその文字が表示されるまで確認を繰り返し、表示されるとすぐに次の行へ進みます。この文字は予約を保存した後に表示されるので、次の行で予約を調べるときには保存が終わっています。処理を遅らせないサーバーなら、ボタンを押してから約
        {waited({ way: 'text', speed: 'fast' })}ミリ秒で確認が終わりました。
      </p>
      {go('処理に2.5秒かかるサーバーで、画面の文字を待つ', 'text', 'slow')}
      <p>
        待つ時間には上限があり、デフォルトでは2秒です。表示されないまま2秒たつと、探した文字と、そのとき画面にあった文字を出力して失敗します。時間のかかる処理だと分かっている画面では、
        <code>have_text("受け付けました", wait: 10)</code> のように、その確認だけ上限を延ばします。
      </p>
      <Rows
        label="確認する時期とサーバーの処理時間ごとに、10回のうち成功した回数"
        columns={['予約を確認する時期', ...speeds.map((s) => (s.value === 'fast' ? s.label : `${s.label}遅らせる`))]}
        rows={timingRows}
      />
      <p>
        <code>expect(page).to have_</code> で始まる確認は、条件を満たすまで待ちます。<code>page.text</code>{' '}
        で取り出した文字を <code>eq</code>{' '}
        で比べる書き方や、データベースを調べる行は待ちません。文字が画面から消えたことは <code>have_no_text</code>
        、別のページへ移動したことは <code>have_current_path</code> で確認します。
      </p>
      <h3>テストのデータが、ブラウザの画面にも表示される理由</h3>
      <p>
        テストで作成したイベントはまだコミットされていません。「FactoryBotとテストデータ」の節で見たとおり、別のコネクションからは見えないはずです。それでも、ブラウザで開いたページには表示されます。システムスペックでは、テストを実行するプロセスの中で、別のスレッドとしてPumaが動きます。Railsはどちらのスレッドにも同じコネクションを使わせるので、コミットしていないデータも読み取れます。画面から保存した予約も同じトランザクションに含まれ、テストの後に一緒にロールバックされます。
      </p>
      <h3>直し忘れたJavaScriptを見つける</h3>
      <p>書き直したテストを、パラメータを変えたアプリで実行します。リクエストスペックは成功しますが、このテストは失敗しました。</p>
      <CodeBlock title="bundle exec rspec spec/system/booking_spec.rb の出力（所要時間を除く）" lang="txt" code={apps.params.system.replaceAll('booking_text', 'booking')} />
      <p>
        画面にあったのは見出しとフォームの文字だけで、申し込みの結果は表示されていません。失敗したときの画面は <code>tmp/capybara</code> に画像で保存されます。CIのサーバーは実行が終わると削除されるので、失敗したときだけ、このディレクトリをCIのサービスに保存する設定を追加しておきます。
      </p>
      <CodeBlock title="entry.js の変更（変更した行）" lang="txt" code={changed(script).split('\n').slice(1).join('\n')} />
      <p>JavaScriptも新しい形に直すと、2つのテストがどちらも成功しました。</p>
      <h3>システムスペックは主な流れだけに書く</h3>
      <p>
        「申し込むと、予約が保存される」という同じ内容を10回ずつ実行し、1件の所要時間の中央値（短い順に並べたときの真ん中の値）を比べました。リクエストスペックは{request}
        ミリ秒、システムスペックは{system.toLocaleString('ja-JP')}
        ミリ秒です。入力の誤りや権限の組み合わせまでシステムスペックで書くと、CIの待ち時間が延び、失敗したときに調べる範囲も広がります。
      </p>
      <p>
        システムスペックには、ログイン、申し込み、キャンセル、支払いのように、使えなくなるとすぐに困る操作を1件ずつ書きます。条件ごとの違いはモデルスペックとリクエストスペックで確認します。
      </p>
      <Decision
        label="映画の座席を選ぶ画面"
        hint="映画館のサイトでは、座席と券の種類を選ぶと、合計金額がJavaScriptで画面に表示されます。料金は年齢、曜日、割引の組み合わせで24通りあります。どのようにテストしますか。"
        options={[
          [
            '24通りの計算はモデルスペックで、画面は1通りだけをシステムスペックで確認する',
            '料金の計算の誤りはモデルスペックですぐに分かります。システムスペックの1件では、JavaScriptが金額を受け取り、画面に表示するところまでを確認します。JavaScriptの中でも料金を計算しているなら、計算をサーバーにまとめられるかを先に検討します。',
            true,
          ],
          [
            '24通りを、すべてシステムスペックで確認する',
            '画面に表示された金額を、そのまま確認できます。その代わり、料金を1つ変えるたびに、ブラウザを操作する24件のテストが終わるのを待つことになります。失敗したときは、料金の計算と画面の表示のどちらが原因かも調べます。',
            false,
          ],
        ]}
      />
    </>
  )
}

/** 第52章の最後の節。文字の色やラベルなど、操作のテストでは分からない見やすさを調べる。 */
export function Readability({ show, select }: { show: (label: string, action?: () => void) => ReactNode; select: (v: LookView) => void }) {
  return (
    <>
      <h2>申し込みのテストでは、読みにくい画面に気づけない</h2>
      <p>
        申し込みフォームの見た目を変えました。入力欄のラベルを外し、<code>placeholder</code>{' '}
        属性で、欄の中に「名前」と薄く表示します。送信ボタンはオレンジ色の背景に白い文字です。
      </p>
      <CodeBlock title="フォームの見た目の変更（変更した行）" lang="txt" code={changed(design)} />
      <p>
        <code>fill_in</code> は <code>placeholder</code>{' '}
        の文字からも入力欄を探せるので、前の節で書いた申し込みのテストは成功します。画面が読みやすいかどうかは、このテストでは確認していません。
      </p>
      <h3>画面のHTMLと色を自動で調べる</h3>
      <p>
        画面のHTMLと文字の色を調べるgemの <code>axe-core-rspec</code> をGemfileに追加し、次のテストを書きました。
      </p>
      <CodeBlock title="spec/system/event_page_spec.rb" lang="rb" code={extractRegion(pageSpec, 'spec')} />
      <p>
        <code>according_to</code> には調べる基準を指定します。<code>:wcag2a</code> と <code>:wcag2aa</code>{' '}
        は第10章で紹介したWCAGの適合レベルAとAAです。適合レベルはA、AA、AAAの順に厳しくなります。AAAは内容によって満たせない基準もあるので、サイト全体ではAAまでを目標にするのが一般的です。
      </p>
      {show('見た目を変えたフォームを調べる', () => select({ look: 'design', name: '' }))}
      <p>見やすさの検査だけが失敗し、ボタンの文字の色が基準を満たしていないと報告されました。</p>
      <CodeBlock title="bundle exec rspec spec/system/event_page_spec.rb の出力（一部）" lang="txt" code={contrast} caption="長い行は、途中で改行しています。" />
      <p>
        文字と背景の明るさの差を表すコントラスト比が1.97で、基準の4.5に足りません。この差が小さいと、視力の弱い人や、明るい屋外でスマートフォンを使う人には読みにくくなります。
      </p>
      <h3>検査では報告されない問題</h3>
      <p>
        一方、ラベルを外したことは報告されませんでした。この検査は <code>placeholder</code>{' '}
        があれば、入力欄に名前が付いていると判断します。実習のフォームに名前を入力してみてください。
      </p>
      {show('見た目を変えたフォームに名前を入力する', () => select({ look: 'design', name: '青木 葵' }))}
      <p>
        <code>placeholder</code>{' '}
        の文字は入力を始めると消えるので、書いた後で何の欄だったかを確かめられません。住所や電話番号も入力するフォームなら、見直すときに困ります。
      </p>
      <CodeBlock title="直した行" lang="txt" code={changed(fix)} />
      {show('直したフォームを調べる', () => select({ look: 'fixed', name: '青木 葵' }))}
      <p>ボタンの文字を黒にし、ラベルも元に戻すと、2つのテストが成功しました。入力した後も名前の欄だと分かります。</p>
      <h3>人が操作して確認すること</h3>
      <p>
        自動の検査で見つかるのは、問題の一部だけです。画面を変更したときは、次の4つを人が確認します。申し込みやログインのように、操作できないとサービスを使えなくなる画面から始めてください。
      </p>
      <Rows
        label="画面を変更したときに人が確認すること"
        columns={['確認すること', '確認の方法']}
        rows={[
          ['キーボードだけで申し込めるか', 'Tabキーで移動し、Enterキーで送信する。今どこを操作しているかが、枠線などで分かるかも見る'],
          ['エラーの内容が音声で伝わるか', 'スクリーンリーダーを動かし、名前を空にして送信する。macOSのVoiceOverは標準で入っていて、WindowsではNVDAを無料で使える'],
          ['文字を大きくしても使えるか', 'ブラウザの表示を200%に拡大し、隠れるボタンや文字がないかを見る'],
          ['色を見分けられなくても状態が分かるか', '満席やエラーを色だけで示している所を探し、文字を添える'],
        ]}
      />
      <Decision
        label="検査が成功した検索画面"
        hint="図書館の蔵書検索では、借りられる本に緑の丸、貸し出し中の本に赤の丸を表示しています。axe-core-rspecの検査は成功していますが、「どの本を借りられるのか分からない」という問い合わせが届きました。どうしますか。"
        options={[
          [
            '2つの丸を、背景とのコントラスト比が高い色に変える',
            '背景との差ははっきりします。それでも、赤と緑を見分けにくい人には、2つの丸が同じ状態に見えることがあります。音声で読み上げたときも、色の違いは伝わりません。',
            false,
          ],
          [
            '丸の横に「貸し出し可」「貸し出し中」と表示する',
            '色を見分けられない人にも、読み上げで使う人にも、状態が伝わります。ほかの画面にも色だけで示している所がないかを調べ、画面のレビューで確認する項目に加えます。',
            true,
          ],
        ]}
      />
      <p>
        これで、通知する相手や内容を変更したときの影響も、画面の操作が最後まで進むかどうかも、テストで調べられます。ただし、テストで確認できるのは自分たちが考えた使い方だけです。次の章では、増えた機能を公開する前に外部の会社へ点検を依頼します。届いた7件の報告を自分たちで再現し、直す順番を決めます。
      </p>
    </>
  )
}
