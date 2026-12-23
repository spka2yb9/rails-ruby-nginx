config.after_initialize do |app|
  dispatch = app.config.action_dispatch
  keys = ActiveSupport::KeyGenerator.new(
    app.secret_key_base, iterations: 1000, hash_digest_class: OpenSSL::Digest::SHA256
  )
  key = keys.generate_key(dispatch.authenticated_encrypted_cookie_salt,
                          ActiveSupport::MessageEncryptor.key_len)
  dispatch.cookies_rotations.rotate :encrypted, key
end
