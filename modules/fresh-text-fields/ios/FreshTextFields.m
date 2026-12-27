#import <Foundation/Foundation.h>
#import <objc/runtime.h>

/**
 * React Native keeps text fields that left the screen and hands them to the next page that needs
 * one. What iOS put on a field goes along: the yellow strong-password cover from Create account
 * landed on "Your name" in a first review, which then took no typing.
 *
 * React Native asks each kind of view whether it may be reused (+shouldBeRecycled, in
 * RCTComponentViewFactory). This answers no for text fields, so each page gets a new one.
 */
@interface FreshTextFields : NSObject
@end

@implementation FreshTextFields

+ (void)load
{
  Class field = NSClassFromString(@"RCTTextInputComponentView");
  if (!field) {
    return;
  }
  IMP no = imp_implementationWithBlock(^BOOL(id _self) {
    return NO;
  });
  class_replaceMethod(object_getClass(field), NSSelectorFromString(@"shouldBeRecycled"), no, "B@:");
}

@end
