package com.ycngmn.nobook.utils

import android.webkit.CookieManager
import android.webkit.WebView
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

// Account ids are AUTOINCREMENT, so a new account never inherits a removed account's profile.
private fun profileName(accountId: Long) = "account_$accountId"

fun isMultiAccountSupported() = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)

/**
 * Puts the WebView into the account's own profile (cookies, storage, cache); with no account it
 * stays in the default profile. Must be the first call on a new WebView.
 * Returns the cookie manager of the profile in use.
 */
fun applyAccountProfile(webView: WebView, accountId: Long?): CookieManager {
    if (accountId == null || !isMultiAccountSupported()) return CookieManager.getInstance()
    WebViewCompat.setProfile(webView, profileName(accountId))
    return WebViewCompat.getProfile(webView).cookieManager
}

/** Logs a removed account out. A profile already loaded in this process cannot be deleted, only emptied. */
fun wipeAccountProfile(accountId: Long) {
    if (!isMultiAccountSupported()) return
    val store = ProfileStore.getInstance()
    runCatching { store.deleteProfile(profileName(accountId)) }.onFailure {
        store.getProfile(profileName(accountId))?.let { profile ->
            profile.cookieManager.removeAllCookies { profile.cookieManager.flush() }
            profile.webStorage.deleteAllData()
        }
    }
}
