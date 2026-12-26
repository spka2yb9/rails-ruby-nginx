class User < ApplicationRecord
  devise :database_authenticatable, :registerable,
         :recoverable, :rememberable, :validatable

  validates :password, not_pwned: {
    message: "は過去に漏えいしています。ほかで使っていないものを選んでください",
    request_options: {open_timeout: 1, read_timeout: 1}
  }
end
